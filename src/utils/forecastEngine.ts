import type {
  BacktestMetrics,
  DailyServiceRecord,
  DayType,
  EventFlag,
  ForecastConfig,
  ItemForecast,
  ManagerOverride,
  MenuItem,
  PlannedEvent,
  PolicyEvaluation,
  PolicyId,
  ReconciliationResult,
  SystemAlert,
  WeatherCondition,
} from '../types/canteen';

/**
 * FR-01: Verify inventory conservation: prepared = sold + leftover (+ documented disposal).
 */
export function checkReconciliation(record: DailyServiceRecord): ReconciliationResult {
  const expected = record.units_sold + record.leftover_units + (record.documented_disposal || 0);
  const discrepancy = record.units_prepared - expected;
  if (discrepancy === 0) {
    return {
      isValid: true,
      discrepancy: 0,
      status: record.documented_disposal > 0 ? 'Documented Disposal' : 'Reconciled',
    };
  }
  return {
    isValid: false,
    discrepancy,
    status: 'Mismatch',
  };
}

/**
 * FR-03 & AT-01: Detect right-censored stock-outs where observed sales hit prepared ceiling.
 */
export function isStockOutCensored(record: DailyServiceRecord): boolean {
  return (
    record.day_type !== 'Closure' &&
    record.units_prepared > 0 &&
    record.leftover_units === 0 &&
    record.units_sold >= record.units_prepared
  );
}

/**
 * Estimate unconstrained demand when stock-out censoring occurs.
 * Early sell-outs receive a higher uplift than late sell-outs.
 */
export function estimateUncensoredDemand(
  record: DailyServiceRecord,
  baseUpliftFactor = 0.2
): number {
  if (!isStockOutCensored(record)) {
    return record.units_sold;
  }
  let urgencyBoost = 1.0;
  if (record.stock_out_time) {
    const [hh, mm] = record.stock_out_time.split(':').map(Number);
    const mins = hh * 60 + mm;
    // Earlier sell-outs within Breakfast (8-10:30), Lunch (12-14:30), Snacks (16-18:30)
    if (record.meal_slot === 'Breakfast' && mins < 580) urgencyBoost = 1.25;
    if (record.meal_slot === 'Lunch' && mins < 780) urgencyBoost = 1.35;
    if (record.meal_slot === 'Snacks' && mins < 1030) urgencyBoost = 1.25;
  }
  return Math.round(record.units_sold * (1 + baseUpliftFactor * urgencyBoost));
}

// Standard Normal PDF, CDF, and Inverse CDF (Acklam's rational approximation)
export function normPdf(z: number): number {
  return Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);
}

export function normCdf(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989422804014327 * Math.exp(-0.5 * z * z);
  const p =
    d *
    t *
    (0.31938153 +
      t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z >= 0 ? 1 - p : p;
}

export function normInv(p: number): number {
  const clamped = Math.min(0.995, Math.max(0.005, p));
  const a = [
    -3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2,
    1.38357751867269e2, -3.066479806614716e1, 2.506628277459239,
  ];
  const b = [
    -5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2,
    6.680131188771972e1, -1.328068155288572e1,
  ];
  const c = [
    -7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838,
    -2.549732539343734, 4.374664141464968, 2.938163982698783,
  ];
  const d = [
    7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996,
    3.754408661907416,
  ];

  const pLow = 0.02425;
  const pHigh = 1 - pLow;
  if (clamped < pLow) {
    const q = Math.sqrt(-2 * Math.log(clamped));
    return (
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }
  if (clamped <= pHigh) {
    const q = clamped - 0.5;
    const r = q * q;
    return (
      ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
    );
  }
  const q = Math.sqrt(-2 * Math.log(1 - clamped));
  return -(
    (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
    ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
  );
}

export function getDayTypeMultiplier(dayType: DayType, item: MenuItem): number {
  switch (dayType) {
    case 'Weekend':
      return 0.72;
    case 'Exam':
      return item.meal_slot === 'Snacks' ? 1.12 : 0.94;
    case 'Holiday':
      return 0.42;
    case 'Closure':
      return 0;
    default:
      return 1.0;
  }
}

export function getEventMultiplier(eventFlag: EventFlag, item: MenuItem): number {
  switch (eventFlag) {
    case 'TechFest':
      return 1.38;
    case 'SportsMeet':
      return 1.3;
    case 'GuestLecture':
      return item.meal_slot === 'Snacks' ? 1.24 : 1.08;
    case 'ExamPrep':
      return 1.06;
    default:
      return 1.0;
  }
}

export function getWeatherMultiplier(weather: WeatherCondition, item: MenuItem): number {
  if (weather === 'Rainy') {
    if (item.item_id === 'ITM-06' || item.item_id === 'ITM-01') return 1.24;
    if (item.item_id === 'ITM-08') return 0.72;
    return 0.98;
  }
  if (weather === 'Hot') {
    if (item.item_id === 'ITM-08') return 1.34;
    if (item.item_id === 'ITM-06') return 0.88;
    return 1.0;
  }
  if (weather === 'Pleasant') {
    return 1.04;
  }
  return 1.0;
}

/**
 * Resolve active event flag for the target forecast date from PlannedEvents (AT-02).
 * Cancelled events contribute zero boost ('None').
 */
export function resolveActiveEventForDate(
  targetDate: string,
  plannedEvents: PlannedEvent[],
  slot?: string
): { eventFlag: EventFlag; activeEvents: PlannedEvent[] } {
  const matching = plannedEvents.filter(
    (e) =>
      e.status === 'Active' &&
      e.event_date === targetDate &&
      (!slot || e.affected_slots.includes(slot as MenuItem['meal_slot']))
  );
  if (matching.length === 0) {
    return { eventFlag: 'None', activeEvents: [] };
  }
  // Pick event with highest expected boost
  const sorted = [...matching].sort((a, b) => b.expected_boost_pct - a.expected_boost_pct);
  return { eventFlag: sorted[0].event_flag, activeEvents: matching };
}

/**
 * Evaluate expected waste, lost-sales, and stock-out probability for a given prep quantity Q
 * under Normal demand N(mean, stdDev) using Newsvendor loss integral.
 */
export function evaluateQuantityPolicy(
  policy: PolicyId,
  label: string,
  description: string,
  qty: number,
  mean: number,
  stdDev: number,
  item: MenuItem,
  shortagePenaltyMultiplier: number,
  safetyCapped: boolean
): PolicyEvaluation {
  const safeStd = Math.max(4, stdDev);
  const z = (qty - mean) / safeStd;
  // Standard normal loss function L(z) = phi(z) - z * (1 - Phi(z))
  const lossZ = normPdf(z) - z * (1 - normCdf(z));
  const expectedUnmet = Math.max(0, safeStd * lossZ);
  const expectedSold = Math.max(0, Math.min(qty, mean - expectedUnmet));
  const expectedLeftover = Math.max(0, qty - expectedSold);

  const unitWasteCost = item.unit_cost;
  const unitMargin = Math.max(0, item.selling_price - item.unit_cost);
  const effectiveShortagePenalty =
    unitMargin + item.shortage_penalty * shortagePenaltyMultiplier;

  const wasteCost = expectedLeftover * unitWasteCost;
  const lostSalesCost = expectedUnmet * effectiveShortagePenalty;
  const serviceLevel = normCdf(z);

  return {
    policy,
    label,
    description,
    recommended_qty: qty,
    safety_capped: safetyCapped,
    expected_sold: Number(expectedSold.toFixed(1)),
    expected_leftover: Number(expectedLeftover.toFixed(1)),
    expected_unmet: Number(expectedUnmet.toFixed(1)),
    waste_cost: Math.round(wasteCost),
    lost_sales_cost: Math.round(lostSalesCost),
    total_expected_cost: Math.round(wasteCost + lostSalesCost),
    stockout_probability: Number((1 - serviceLevel).toFixed(3)),
    service_level: Number(serviceLevel.toFixed(3)),
  };
}

/**
 * Compute item-wise demand forecast, uncertainty bands, 3-policy simulation, and NFR-01 constraints.
 */
export function computeItemForecasts(
  items: MenuItem[],
  records: DailyServiceRecord[],
  config: ForecastConfig,
  plannedEvents: PlannedEvent[],
  overrides: Record<string, ManagerOverride>
): ItemForecast[] {
  return items.map((item) => {
    const itemRecords = records
      .filter((r) => r.item_id === item.item_id)
      .filter((r) => (config.exclude_closure_days ? r.day_type !== 'Closure' : true))
      .sort((a, b) => a.service_date.localeCompare(b.service_date));

    const recent7 = itemRecords.slice(-7);
    const sameDayType = itemRecords.filter((r) => r.day_type === config.day_type);
    const baselinePool = sameDayType.length >= 2 ? sameDayType.slice(-7) : recent7;

    // Naive baseline: average of raw observed sold (ignores censoring)
    const baselineRawAvg =
      baselinePool.length > 0
        ? baselinePool.reduce((acc, r) => acc + r.units_sold, 0) / baselinePool.length
        : 80;
    const baselineForecast = Math.max(0, Math.round(baselineRawAvg));

    // Candidate Model: normalize historical records to regular/clear/no-event baseline using uncensored demand
    const normalizedDemands: number[] = [];
    let censoredCount = 0;
    let observedSum = 0;
    let uncensoredSum = 0;

    itemRecords.forEach((rec) => {
      const censored = isStockOutCensored(rec);
      if (censored) censoredCount += 1;
      const uncensored = estimateUncensoredDemand(rec, config.censoring_uplift_factor);
      observedSum += rec.units_sold;
      uncensoredSum += uncensored;

      const dMult = Math.max(0.25, getDayTypeMultiplier(rec.day_type, item));
      const eMult = getEventMultiplier(rec.event_flag, item);
      const wMult = getWeatherMultiplier(rec.weather, item);
      const normalized = uncensored / (dMult * eMult * wMult);
      normalizedDemands.push(normalized);
    });

    // Exponentially weighted average giving higher weight to recent 10 days & ObservedSpotCount
    let weightedSum = 0;
    let weightTotal = 0;
    normalizedDemands.forEach((val, idx) => {
      const rec = itemRecords[idx];
      const recencyWeight = Math.pow(1.08, idx);
      const sourceBoost = rec.data_source === 'ObservedSpotCount' ? 1.35 : 1.0;
      const surpriseDampen = rec.is_surprise_day ? 0.55 : 1.0;
      const w = recencyWeight * sourceBoost * surpriseDampen;
      weightedSum += val * w;
      weightTotal += w;
    });

    const baseLevel = weightTotal > 0 ? weightedSum / weightTotal : 90;

    const { eventFlag } = resolveActiveEventForDate(
      config.target_date,
      plannedEvents,
      item.meal_slot
    );

    const dayMult = getDayTypeMultiplier(config.day_type, item);
    const eventMult = getEventMultiplier(eventFlag, item);
    const weatherMult = getWeatherMultiplier(config.weather, item);

    const candidateForecast =
      config.day_type === 'Closure'
        ? 0
        : Math.max(8, Math.round(baseLevel * dayMult * eventMult * weatherMult));

    // Residual std dev from normalized history
    const meanNorm =
      normalizedDemands.length > 0
        ? normalizedDemands.reduce((a, b) => a + b, 0) / normalizedDemands.length
        : 90;
    const variance =
      normalizedDemands.length > 1
        ? normalizedDemands.reduce((acc, v) => acc + Math.pow(v - meanNorm, 2), 0) /
          (normalizedDemands.length - 1)
        : 144;
    const rawStd = Math.sqrt(variance) * dayMult * eventMult * weatherMult;
    const stdDev = Math.max(6, Math.round(rawStd));

    const p10 = Math.max(0, Math.round(candidateForecast + normInv(0.1) * stdDev));
    const p50 = candidateForecast;
    const p90 = Math.round(candidateForecast + normInv(0.9) * stdDev);

    // Critical fractile (Newsvendor)
    const unitWaste = item.unit_cost;
    const unitShortage =
      Math.max(0, item.selling_price - item.unit_cost) +
      item.shortage_penalty * config.shortage_penalty_multiplier;
    const criticalFractile = unitShortage / (unitShortage + unitWaste);

    // Compute 3 policy quantities (capped by NFR-01 max_safe_batch!)
    const applySafetyCap = (rawQ: number): { qty: number; capped: boolean } => {
      if (config.day_type === 'Closure') return { qty: 0, capped: false };
      const bounded = Math.max(0, Math.round(rawQ));
      if (bounded > item.max_safe_batch) {
        return { qty: item.max_safe_batch, capped: true };
      }
      return { qty: bounded, capped: false };
    };

    const consFractile = Math.min(0.62, Math.max(0.35, criticalFractile * 0.72));
    const consRaw = candidateForecast + normInv(consFractile) * stdDev;
    const consCap = applySafetyCap(consRaw);

    const balRaw = candidateForecast + normInv(criticalFractile) * stdDev;
    const balCap = applySafetyCap(balRaw);

    const highFractile = Math.max(0.91, Math.min(0.96, criticalFractile + 0.16));
    const highRaw = candidateForecast + normInv(highFractile) * stdDev;
    const highCap = applySafetyCap(highRaw);

    const policyBreakdown: Record<PolicyId, PolicyEvaluation> = {
      Conservative: evaluateQuantityPolicy(
        'Conservative',
        'Conservative (Waste-Min)',
        'Targets lower waste & perishable exposure (~60% service level).',
        consCap.qty,
        candidateForecast,
        stdDev,
        item,
        config.shortage_penalty_multiplier,
        consCap.capped
      ),
      Balanced: evaluateQuantityPolicy(
        'Balanced',
        'Balanced Newsvendor',
        `Cost-optimal critical fractile (${(criticalFractile * 100).toFixed(0)}%) balancing waste & stock-out cost.`,
        balCap.qty,
        candidateForecast,
        stdDev,
        item,
        config.shortage_penalty_multiplier,
        balCap.capped
      ),
      HighService: evaluateQuantityPolicy(
        'HighService',
        'High-Service (Stockout-Min)',
        'Protects peak student satisfaction (~92% service level) within safety cap.',
        highCap.qty,
        candidateForecast,
        stdDev,
        item,
        config.shortage_penalty_multiplier,
        highCap.capped
      ),
    };

    const selectedEval = policyBreakdown[config.selected_policy];
    const override = overrides[item.item_id];
    const hasOverride = override !== undefined;
    const effectiveQty = hasOverride ? override.override_qty : selectedEval.recommended_qty;

    const activeEvaluation = hasOverride
      ? evaluateQuantityPolicy(
          config.selected_policy,
          `${selectedEval.label} + Override`,
          `Manager override: ${override.reason || 'Manual adjustment'}`,
          effectiveQty,
          candidateForecast,
          stdDev,
          item,
          config.shortage_penalty_multiplier,
          effectiveQty > item.max_safe_batch
        )
      : selectedEval;

    const n = itemRecords.length || 1;
    return {
      item,
      baseline_forecast: baselineForecast,
      candidate_forecast: candidateForecast,
      uncensored_avg: Math.round(uncensoredSum / n),
      observed_avg: Math.round(observedSum / n),
      censoring_rate: Number((censoredCount / n).toFixed(2)),
      censored_days_count: censoredCount,
      std_dev: stdDev,
      p10,
      p50,
      p90,
      critical_fractile: Number(criticalFractile.toFixed(3)),
      recommended_qty: selectedEval.recommended_qty,
      effective_qty: effectiveQty,
      has_override: hasOverride,
      override,
      safety_capped: selectedEval.safety_capped || effectiveQty > item.max_safe_batch,
      stock_insufficient: effectiveQty > item.current_stock_units,
      policy_breakdown: policyBreakdown,
      active_evaluation: activeEvaluation,
      factor_multipliers: {
        day_type: Number(dayMult.toFixed(2)),
        event: Number(eventMult.toFixed(2)),
        weather: Number(weatherMult.toFixed(2)),
      },
    };
  });
}

/**
 * Rolling walk-forward backtest over the last 14 valid days comparing
 * Seasonal/Rolling Baseline vs Censoring-Aware Candidate Demand Model.
 */
export function computeBacktestMetrics(
  items: MenuItem[],
  records: DailyServiceRecord[],
  config: ForecastConfig
): BacktestMetrics {
  const validRecords = records
    .filter((r) => (config.exclude_closure_days ? r.day_type !== 'Closure' : true))
    .sort((a, b) => a.service_date.localeCompare(b.service_date));

  const uniqueDates = Array.from(new Set(validRecords.map((r) => r.service_date))).sort();
  const evalDates = new Set(uniqueDates.slice(-14));

  let baseAbsSum = 0;
  let candAbsSum = 0;
  let baseSqSum = 0;
  let candSqSum = 0;
  let actualSum = 0;
  let count = 0;

  const errorSamples: BacktestMetrics['top_errors'] = [];

  items.forEach((item) => {
    const itemRecs = validRecords.filter((r) => r.item_id === item.item_id);
    itemRecs.forEach((rec, idx) => {
      if (!evalDates.has(rec.service_date) || idx < 5) return;
      const history = itemRecs.slice(Math.max(0, idx - 7), idx);

      // Baseline: simple 7-day observed mean
      const basePred = Math.round(
        history.reduce((s, h) => s + h.units_sold, 0) / history.length
      );

      // Candidate: normalized uncensored mean * current day factors
      const normVals = history.map((h) => {
        const unc = estimateUncensoredDemand(h, config.censoring_uplift_factor);
        return (
          unc /
          (Math.max(0.25, getDayTypeMultiplier(h.day_type, item)) *
            getEventMultiplier(h.event_flag, item) *
            getWeatherMultiplier(h.weather, item))
        );
      });
      const avgNorm = normVals.reduce((a, b) => a + b, 0) / normVals.length;
      const candPred = Math.round(
        avgNorm *
          getDayTypeMultiplier(rec.day_type, item) *
          getEventMultiplier(rec.event_flag, item) *
          getWeatherMultiplier(rec.weather, item)
      );

      const actual = estimateUncensoredDemand(rec, config.censoring_uplift_factor);
      const baseErr = Math.abs(actual - basePred);
      const candErr = Math.abs(actual - candPred);

      baseAbsSum += baseErr;
      candAbsSum += candErr;
      baseSqSum += baseErr * baseErr;
      candSqSum += candErr * candErr;
      actualSum += actual;
      count += 1;

      errorSamples.push({
        service_date: rec.service_date,
        item_name: item.name,
        actual_demand: actual,
        baseline_pred: basePred,
        candidate_pred: candPred,
        abs_error: candErr,
        note: rec.is_surprise_day
          ? rec.surprise_note || 'Surprise demand spike'
          : isStockOutCensored(rec)
            ? `Stock-out censored at ${rec.stock_out_time || 'service'} (observed ${rec.units_sold})`
            : `${rec.day_type} · ${rec.weather}${rec.event_flag !== 'None' ? ` · ${rec.event_flag}` : ''}`,
      });
    });
  });

  const safeCount = Math.max(1, count);
  const safeActual = Math.max(1, actualSum);
  const topErrors = errorSamples.sort((a, b) => b.abs_error - a.abs_error).slice(0, 5);

  return {
    baseline_mae: Number((baseAbsSum / safeCount).toFixed(2)),
    candidate_mae: Number((candAbsSum / safeCount).toFixed(2)),
    baseline_rmse: Number(Math.sqrt(baseSqSum / safeCount).toFixed(2)),
    candidate_rmse: Number(Math.sqrt(candSqSum / safeCount).toFixed(2)),
    baseline_wape: Number(((baseAbsSum / safeActual) * 100).toFixed(1)),
    candidate_wape: Number(((candAbsSum / safeActual) * 100).toFixed(1)),
    sample_count: count,
    top_errors: topErrors,
  };
}

/**
 * Generate real-time alerts for stock-outs, FR-01 mismatches, NFR-01 shelf-life limits,
 * low ingredient stock, and documented surprise demand days.
 */
export function buildSystemAlerts(
  records: DailyServiceRecord[],
  forecasts: ItemForecast[]
): SystemAlert[] {
  const alerts: SystemAlert[] = [];

  // 1. FR-01 Reconciliation mismatches
  records.forEach((rec) => {
    const res = checkReconciliation(rec);
    if (!res.isValid) {
      alerts.push({
        id: `fr01-${rec.id}`,
        severity: 'critical',
        category: 'Reconciliation (FR-01)',
        title: `Reconciliation mismatch on ${rec.service_date} (${rec.item_id})`,
        detail: `Prepared (${rec.units_prepared}) ≠ Sold (${rec.units_sold}) + Leftover (${rec.leftover_units}) + Disposal (${rec.documented_disposal}). Variance: ${res.discrepancy > 0 ? `+${res.discrepancy}` : res.discrepancy} units.`,
        item_id: rec.item_id,
        service_date: rec.service_date,
      });
    }
  });

  // 2. Stock-out censoring alerts (FR-03 / AT-01)
  forecasts
    .filter((f) => f.censoring_rate >= 0.25)
    .forEach((f) => {
      alerts.push({
        id: `censor-${f.item.item_id}`,
        severity: 'warning',
        category: 'Stock-Out Censoring',
        title: `Frequent early sell-out on ${f.item.name} (${Math.round(f.censoring_rate * 100)}% of days)`,
        detail: `Observed avg ${f.observed_avg} units is right-censored; uncensored true demand estimate is ${f.uncensored_avg} units (forecast: ${f.candidate_forecast}).`,
        item_id: f.item.item_id,
      });
    });

  // 3. NFR-01 Safety / Shelf-life cap triggers
  forecasts
    .filter((f) => f.safety_capped)
    .forEach((f) => {
      alerts.push({
        id: `nfr01-${f.item.item_id}`,
        severity: 'warning',
        category: 'Shelf-Life (NFR-01)',
        title: `Batch safety cap active for ${f.item.name}`,
        detail: `Holding capacity capped at ${f.item.max_safe_batch} units (${f.item.shelf_life_hours}h shelf-life). Do not exceed without staged batch cooking.`,
        item_id: f.item.item_id,
      });
    });

  // 4. Ingredient stock shortage vs planned prep
  forecasts
    .filter((f) => f.stock_insufficient || f.item.current_stock_units <= f.item.reorder_threshold)
    .forEach((f) => {
      alerts.push({
        id: `stock-${f.item.item_id}`,
        severity: f.stock_insufficient ? 'critical' : 'warning',
        category: 'Inventory Stock',
        title: f.stock_insufficient
          ? `Insufficient ingredient stock for ${f.item.name}`
          : `Low stock threshold reached for ${f.item.name}`,
        detail: `Available stock: ${f.item.current_stock_units} portions vs planned prep: ${f.effective_qty} (reorder threshold: ${f.item.reorder_threshold}).`,
        item_id: f.item.item_id,
      });
    });

  // 5. Documented Surprise Demand Day (SRS Section 08)
  const surpriseRec = records.find((r) => r.is_surprise_day);
  if (surpriseRec) {
    alerts.push({
      id: `surprise-${surpriseRec.service_date}`,
      severity: 'info',
      category: 'Surprise Day',
      title: `Documented Surprise Demand Day (${surpriseRec.service_date})`,
      detail:
        surpriseRec.surprise_note ||
        'Unscheduled weather/campus surge caused +58% spike; damped in EWMA baseline.',
      service_date: surpriseRec.service_date,
    });
  }

  return alerts;
}
