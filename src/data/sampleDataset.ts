import type {
  DailyServiceRecord,
  DayType,
  EventFlag,
  ForecastConfig,
  MenuItem,
  PlannedEvent,
  WeatherCondition,
} from '../types/canteen';

export const INITIAL_MENU_ITEMS: MenuItem[] = [
  {
    item_id: 'ITM-01',
    name: 'Masala Dosa',
    category: 'Hot Meal',
    meal_slot: 'Breakfast',
    price_band: 'Budget',
    unit_cost: 24,
    selling_price: 55,
    shortage_penalty: 18,
    shelf_life_hours: 3,
    max_safe_batch: 240,
    current_stock_units: 280,
    reorder_threshold: 80,
    perishability_tier: 'Medium',
  },
  {
    item_id: 'ITM-02',
    name: 'Idli Sambar Plate',
    category: 'Hot Meal',
    meal_slot: 'Breakfast',
    price_band: 'Budget',
    unit_cost: 16,
    selling_price: 40,
    shortage_penalty: 14,
    shelf_life_hours: 3.5,
    max_safe_batch: 220,
    current_stock_units: 250,
    reorder_threshold: 70,
    perishability_tier: 'Medium',
  },
  {
    item_id: 'ITM-03',
    name: 'Paneer Rice Bowl',
    category: 'Perishable Bowl',
    meal_slot: 'Lunch',
    price_band: 'Standard',
    unit_cost: 54,
    selling_price: 110,
    shortage_penalty: 32,
    shelf_life_hours: 2.5,
    max_safe_batch: 175,
    current_stock_units: 190,
    reorder_threshold: 65,
    perishability_tier: 'High',
  },
  {
    item_id: 'ITM-04',
    name: 'Chicken Biryani',
    category: 'Perishable Bowl',
    meal_slot: 'Lunch',
    price_band: 'Premium',
    unit_cost: 76,
    selling_price: 150,
    shortage_penalty: 45,
    shelf_life_hours: 2,
    max_safe_batch: 165,
    current_stock_units: 155,
    reorder_threshold: 60,
    perishability_tier: 'High',
  },
  {
    item_id: 'ITM-05',
    name: 'Veg Executive Thali',
    category: 'Hot Meal',
    meal_slot: 'Lunch',
    price_band: 'Standard',
    unit_cost: 46,
    selling_price: 95,
    shortage_penalty: 26,
    shelf_life_hours: 3,
    max_safe_batch: 210,
    current_stock_units: 240,
    reorder_threshold: 75,
    perishability_tier: 'High',
  },
  {
    item_id: 'ITM-06',
    name: 'Samosa & Ginger Chai',
    category: 'Snack & Beverage',
    meal_slot: 'Snacks',
    price_band: 'Budget',
    unit_cost: 13,
    selling_price: 35,
    shortage_penalty: 12,
    shelf_life_hours: 4,
    max_safe_batch: 320,
    current_stock_units: 350,
    reorder_threshold: 100,
    perishability_tier: 'Low',
  },
  {
    item_id: 'ITM-07',
    name: 'Pav Bhaji Combo',
    category: 'Hot Meal',
    meal_slot: 'Snacks',
    price_band: 'Standard',
    unit_cost: 34,
    selling_price: 80,
    shortage_penalty: 22,
    shelf_life_hours: 3,
    max_safe_batch: 185,
    current_stock_units: 130,
    reorder_threshold: 65,
    perishability_tier: 'Medium',
  },
  {
    item_id: 'ITM-08',
    name: 'Cold Coffee Bottle',
    category: 'Snack & Beverage',
    meal_slot: 'Snacks',
    price_band: 'Standard',
    unit_cost: 22,
    selling_price: 60,
    shortage_penalty: 16,
    shelf_life_hours: 6,
    max_safe_batch: 210,
    current_stock_units: 95,
    reorder_threshold: 60,
    perishability_tier: 'Low',
  },
];

export const INITIAL_PLANNED_EVENTS: PlannedEvent[] = [
  {
    id: 'EVT-101',
    title: 'Annual Robotics & Tech Expo',
    event_date: '2026-12-14',
    event_flag: 'TechFest',
    expected_boost_pct: 38,
    status: 'Active',
    affected_slots: ['Breakfast', 'Lunch', 'Snacks'],
    notes: 'Inter-college symposium; ~450 external student visitors expected across Lunch & Snacks.',
  },
  {
    id: 'EVT-102',
    title: 'Department AI Guest Lecture',
    event_date: '2026-12-16',
    event_flag: 'GuestLecture',
    expected_boost_pct: 18,
    status: 'Active',
    affected_slots: ['Snacks'],
    notes: 'Auditorium seminar ending at 16:00; snack counter spike anticipated.',
  },
  {
    id: 'EVT-103',
    title: 'Inter-Hostel Athletics Meet',
    event_date: '2026-12-19',
    event_flag: 'SportsMeet',
    expected_boost_pct: 30,
    status: 'Active',
    affected_slots: ['Breakfast', 'Lunch', 'Snacks'],
    notes: 'High beverage and high-protein lunch bowl demand.',
  },
];

export const INITIAL_FORECAST_CONFIG: ForecastConfig = {
  target_date: '2026-12-14',
  day_type: 'Regular',
  weather: 'Pleasant',
  shortage_penalty_multiplier: 1.0,
  selected_policy: 'Balanced',
  planning_horizon_days: 7,
  censoring_uplift_factor: 0.2,
  exclude_closure_days: true,
};

// Deterministic pseudo-random generator for reproducible synthetic log (SRS Section 05 & T4)
function seededNoise(seed: number): number {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

interface DayCalendarMeta {
  date: string;
  day_type: DayType;
  event_flag: EventFlag;
  weather: WeatherCondition;
  is_surprise_day?: boolean;
  surprise_note?: string;
}

const CALENDAR_30_DAYS: DayCalendarMeta[] = [
  { date: '2026-11-14', day_type: 'Weekend', event_flag: 'None', weather: 'Clear' },
  { date: '2026-11-15', day_type: 'Weekend', event_flag: 'None', weather: 'Clear' },
  { date: '2026-11-16', day_type: 'Regular', event_flag: 'None', weather: 'Clear' },
  { date: '2026-11-17', day_type: 'Regular', event_flag: 'None', weather: 'Pleasant' },
  { date: '2026-11-18', day_type: 'Regular', event_flag: 'GuestLecture', weather: 'Pleasant' },
  { date: '2026-11-19', day_type: 'Regular', event_flag: 'None', weather: 'Hot' },
  { date: '2026-11-20', day_type: 'Regular', event_flag: 'None', weather: 'Hot' },
  { date: '2026-11-21', day_type: 'Weekend', event_flag: 'SportsMeet', weather: 'Clear' },
  { date: '2026-11-22', day_type: 'Weekend', event_flag: 'None', weather: 'Clear' },
  { date: '2026-11-23', day_type: 'Exam', event_flag: 'ExamPrep', weather: 'Pleasant' },
  { date: '2026-11-24', day_type: 'Exam', event_flag: 'ExamPrep', weather: 'Clear' },
  { date: '2026-11-25', day_type: 'Exam', event_flag: 'ExamPrep', weather: 'Rainy' },
  { date: '2026-11-26', day_type: 'Closure', event_flag: 'None', weather: 'Rainy' }, // NFR-03 unusual closure day
  { date: '2026-11-27', day_type: 'Exam', event_flag: 'ExamPrep', weather: 'Pleasant' },
  { date: '2026-11-28', day_type: 'Weekend', event_flag: 'None', weather: 'Clear' },
  { date: '2026-11-29', day_type: 'Weekend', event_flag: 'None', weather: 'Clear' },
  { date: '2026-11-30', day_type: 'Regular', event_flag: 'None', weather: 'Pleasant' },
  { date: '2026-12-01', day_type: 'Regular', event_flag: 'None', weather: 'Clear' },
  { date: '2026-12-02', day_type: 'Regular', event_flag: 'GuestLecture', weather: 'Pleasant' },
  { date: '2026-12-03', day_type: 'Regular', event_flag: 'None', weather: 'Hot' },
  {
    date: '2026-12-04',
    day_type: 'Regular',
    event_flag: 'None',
    weather: 'Rainy',
    is_surprise_day: true,
    surprise_note:
      'Surprise demand spike (+58% on hot snacks & masala dosa): sudden afternoon storm + postponed 3 PM lab kept ~320 extra students inside campus.',
  },
  { date: '2026-12-05', day_type: 'Weekend', event_flag: 'None', weather: 'Pleasant' },
  { date: '2026-12-06', day_type: 'Weekend', event_flag: 'None', weather: 'Clear' },
  { date: '2026-12-07', day_type: 'Regular', event_flag: 'None', weather: 'Clear' },
  { date: '2026-12-08', day_type: 'Regular', event_flag: 'TechFest', weather: 'Pleasant' },
  { date: '2026-12-09', day_type: 'Regular', event_flag: 'None', weather: 'Pleasant' },
  { date: '2026-12-10', day_type: 'Regular', event_flag: 'None', weather: 'Hot' },
  { date: '2026-12-11', day_type: 'Regular', event_flag: 'None', weather: 'Pleasant' },
  // Most recent 2 days: Observed Spot Counts (SRS Section 05)
  { date: '2026-12-12', day_type: 'Weekend', event_flag: 'None', weather: 'Pleasant' },
  { date: '2026-12-13', day_type: 'Weekend', event_flag: 'None', weather: 'Clear' },
];

const BASE_DEMAND: Record<string, number> = {
  'ITM-01': 142, // Masala Dosa
  'ITM-02': 125, // Idli Sambar
  'ITM-03': 118, // Paneer Rice Bowl (often tight / stocked out)
  'ITM-04': 126, // Chicken Biryani (best seller, frequent stock-outs)
  'ITM-05': 135, // Veg Executive Thali
  'ITM-06': 195, // Samosa & Ginger Chai
  'ITM-07': 108, // Pav Bhaji Combo
  'ITM-08': 112, // Cold Coffee Bottle
};

export function generateInitialDataset(): DailyServiceRecord[] {
  const records: DailyServiceRecord[] = [];

  CALENDAR_30_DAYS.forEach((day, dIdx) => {
    const isObserved = day.date === '2026-12-12' || day.date === '2026-12-13';
    const data_source = isObserved ? 'ObservedSpotCount' : 'Synthetic';

    INITIAL_MENU_ITEMS.forEach((item, iIdx) => {
      const seed = dIdx * 31 + iIdx * 17 + 7;
      const noise = (seededNoise(seed) - 0.5) * 0.16; // +/- 8%

      if (day.day_type === 'Closure') {
        // Unusual campus power/water shutdown day (NFR-03)
        const prep = iIdx < 2 ? 25 : 0;
        const sold = iIdx < 2 ? 11 : 0;
        const leftover = prep - sold;
        records.push({
          id: `${day.date}-${item.item_id}`,
          service_date: day.date,
          meal_slot: item.meal_slot,
          item_id: item.item_id,
          units_prepared: prep,
          units_sold: sold,
          leftover_units: leftover,
          documented_disposal: 0,
          price_band: item.price_band,
          event_flag: day.event_flag,
          day_type: day.day_type,
          weather: day.weather,
          data_source,
          disposal_note: 'Unplanned campus utility closure at 10:15 AM',
        });
        return;
      }

      let dayMult = 1.0;
      if (day.day_type === 'Weekend') dayMult = 0.72;
      if (day.day_type === 'Exam') {
        dayMult = item.meal_slot === 'Snacks' ? 1.12 : 0.94;
      }

      let eventMult = 1.0;
      if (day.event_flag === 'TechFest') eventMult = 1.38;
      if (day.event_flag === 'SportsMeet') eventMult = 1.3;
      if (day.event_flag === 'GuestLecture') {
        eventMult = item.meal_slot === 'Snacks' ? 1.24 : 1.08;
      }
      if (day.event_flag === 'ExamPrep') eventMult *= 1.05;

      let weatherMult = 1.0;
      if (day.weather === 'Rainy') {
        if (item.item_id === 'ITM-06' || item.item_id === 'ITM-01') weatherMult = 1.24;
        else if (item.item_id === 'ITM-08') weatherMult = 0.72;
      } else if (day.weather === 'Hot') {
        if (item.item_id === 'ITM-08') weatherMult = 1.34;
        else if (item.item_id === 'ITM-06') weatherMult = 0.88;
      } else if (day.weather === 'Pleasant') {
        weatherMult = 1.04;
      }

      let surpriseMult = 1.0;
      if (day.is_surprise_day && (item.item_id === 'ITM-06' || item.item_id === 'ITM-01' || item.item_id === 'ITM-07')) {
        surpriseMult = 1.58;
      }

      const trueDemand = Math.max(
        18,
        Math.round(BASE_DEMAND[item.item_id] * dayMult * eventMult * weatherMult * surpriseMult * (1 + noise))
      );

      // Simulate realistic canteen prep decisions:
      // Best-sellers (Chicken Biryani ITM-04, Paneer Bowl ITM-03) are under-prepared slightly on high days -> stock-out censoring!
      let prepFactor = 1.06 + (seededNoise(seed + 5) - 0.35) * 0.14;
      if (item.item_id === 'ITM-04' || item.item_id === 'ITM-03') {
        prepFactor = 0.91 + (seededNoise(seed + 9) - 0.5) * 0.12;
      }
      if (day.is_surprise_day) {
        prepFactor = 0.68; // Canteen didn't anticipate the storm/lab surge -> severe stock-out!
      }

      // On ObservedSpotCount days (2026-12-12 and 2026-12-13), make ITM-04 & ITM-03 clearly demonstrate AT-01 early sell-out
      let units_prepared = Math.min(item.max_safe_batch, Math.max(20, Math.round(trueDemand * prepFactor)));
      if (isObserved && item.item_id === 'ITM-04') {
        units_prepared = day.date === '2026-12-12' ? 92 : 95;
      }
      if (isObserved && item.item_id === 'ITM-03') {
        units_prepared = day.date === '2026-12-12' ? 88 : 96;
      }

      let units_sold = Math.min(units_prepared, trueDemand);
      if (isObserved && (item.item_id === 'ITM-04' || item.item_id === 'ITM-03') && day.date === '2026-12-12') {
        units_sold = units_prepared; // Censored early sell-out!
      }

      let leftover_units = Math.max(0, units_prepared - units_sold);
      let documented_disposal = 0;
      let disposal_note: string | undefined;

      // Introduce 1 intentional FR-01 reconciliation discrepancy on 2026-12-10 for ITM-05 so the guard catches it!
      if (day.date === '2026-12-10' && item.item_id === 'ITM-05') {
        leftover_units = Math.max(0, leftover_units - 4);
        disposal_note = 'Unlogged tray count variance (flagged for FR-01 verification)';
      }

      let stock_out_time: string | undefined;
      if (leftover_units === 0 && units_sold === units_prepared && units_prepared > 0) {
        if (item.meal_slot === 'Breakfast') stock_out_time = '09:42';
        else if (item.meal_slot === 'Lunch') stock_out_time = item.item_id === 'ITM-04' ? '12:48' : '13:15';
        else stock_out_time = '17:10';
      }

      records.push({
        id: `${day.date}-${item.item_id}`,
        service_date: day.date,
        meal_slot: item.meal_slot,
        item_id: item.item_id,
        units_prepared,
        units_sold,
        leftover_units,
        documented_disposal,
        disposal_note,
        price_band: item.price_band,
        event_flag: day.event_flag,
        day_type: day.day_type,
        weather: day.weather,
        data_source,
        stock_out_time,
        is_surprise_day: day.is_surprise_day && surpriseMult > 1,
        surprise_note: day.is_surprise_day && surpriseMult > 1 ? day.surprise_note : undefined,
      });
    });
  });

  return records;
}
