# Smart Canteen Food Waste Planner

A modern SaaS-style campus canteen operations and food waste analytics dashboard built with **React**, **Vite**, **Recharts**, **Lucide Icons**, **CSS3 / Tailwind CSS**, and **LocalStorage** persistence.

---

## Design Theme
- **Deep Navy:** `#0B1F2A` (Sidebar & Primary Typography)
- **Emerald Green:** `#10B981` (Active States, Healthy Metrics & Positive Actions)
- **Soft White:** `#F8FAFC` (Clean Dashboard Canvas)
- **Amber:** `#F59E0B` (Leftovers, Shortage Warnings & Stock-out Alerts)

---

## Implemented Modules

| # | Module | Where Implemented | Capabilities |
| --- | --- | --- | --- |
| 1 | **Dashboard** | `src/components/OverviewView.tsx` | Total prepared, food sold, leftovers, waste percentage KPIs, daily/weekly trends, meal-slot breakdown & next-service prep snapshot |
| 2 | **Food Management** | `src/components/FoodManagementView.tsx` | Full **Add, Edit & Delete** CRUD for food items, unit economics, shelf-life caps, reorder thresholds & search/filters |
| 3 | **Demand Forecasting** | `src/components/ForecastingView.tsx` | Rolling baseline vs censoring-aware ML forecast, P10–P90 intervals, seasonal/weather & event calendar simulation |
| 4 | **Inventory Management** | `src/components/InventoryView.tsx` | Real-time stock monitoring, `+50 u` / `-10 u` / custom stock adjustment, daily service ledger & `FR-01` reconciliation |
| 5 | **Waste Analytics** | `src/components/OverviewView.tsx`, `src/components/ReportsView.tsx` | Daily & weekly food waste charts, demand vs leftover split, and meal-slot waste distribution |
| 6 | **Cost Analysis** | `src/components/SimulatorView.tsx` | Historical food waste cost vs estimated lost sales, 3-policy Newsvendor cost simulation & quantity trade-off curve |
| 7 | **Stock-out Alerts** | `src/components/InventoryView.tsx`, `src/components/OverviewView.tsx` | Shortage warnings when stock is below prep plan or reorder threshold, plus one-click restock actions |
| 8 | **Manager Override** | `src/components/ForecastingView.tsx` | Inline manual adjustment of food preparation quantities with reason logging & shelf-life safety cap validation |
| 9 | **Reports** | `src/components/ReportsView.tsx` | Weekly analytics, model backtest error table, downloadable **CSV** & **JSON** reports, print view, and live acceptance tests |

---

## Project Structure

```text
├── index.html
├── package.json
├── vite.config.ts
├── src/
│   ├── App.tsx
│   ├── App.css
│   ├── index.css
│   ├── main.tsx
│   ├── components/
│   │   ├── Layout.tsx
│   │   ├── OverviewView.tsx
│   │   ├── FoodManagementView.tsx
│   │   ├── ForecastingView.tsx
│   │   ├── SimulatorView.tsx
│   │   ├── InventoryView.tsx
│   │   └── ReportsView.tsx
│   ├── context/
│   │   ├── CanteenContext.tsx
│   │   ├── canteenContextValue.ts
│   │   └── useCanteen.ts
│   ├── data/
│   │   └── sampleDataset.ts
│   ├── types/
│   │   └── canteen.ts
│   └── utils/
│       ├── forecastEngine.ts
│       └── forecastEngine.test.ts
```

---

## Running Locally in VS Code (Windows)

### Prerequisites
- **Node.js** (v18 or higher recommended) and **npm** installed on Windows.
- **Visual Studio Code (VS Code)**.

### Step-by-Step Instructions
1. **Open the Project Folder in VS Code**
   - Launch VS Code -> **File** -> **Open Folder...** -> select this project folder.
2. **Open the Integrated Terminal**
   - Press ``Ctrl + ` `` (or **Terminal** -> **New Terminal**).
3. **Install Dependencies**
   ```powershell
   npm install
   ```
4. **Start the Development Server**
   ```powershell
   npm run dev
   ```
   - Open the local URL shown in the terminal (typically `http://localhost:5173`) in your browser.
5. **Run Unit & Acceptance Tests**
   ```powershell
   npm test
   ```
6. **Build for Production (Optional Verification)**
   ```powershell
   npm run build
   ```

All edits to food items, stock counts, planned events, manager overrides, and daily logs are automatically saved in your browser's `localStorage`. You can reset to the baseline sample dataset anytime using the **Reset Baseline Dataset** button in the sidebar.
