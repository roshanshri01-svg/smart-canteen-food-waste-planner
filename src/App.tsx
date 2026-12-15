import { useState } from 'react';
import { FoodManagementView } from './components/FoodManagementView';
import { ForecastingView } from './components/ForecastingView';
import { InventoryView } from './components/InventoryView';
import { Layout, type NavTab } from './components/Layout';
import { OverviewView } from './components/OverviewView';
import { ReportsView } from './components/ReportsView';
import { SimulatorView } from './components/SimulatorView';
import { CanteenProvider } from './context/CanteenContext';

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('overview');

  return (
    <CanteenProvider>
      <Layout activeTab={activeTab} onSelectTab={setActiveTab}>
        <div className="dashboard-fade-in">
          {activeTab === 'overview' && <OverviewView onNavigate={setActiveTab} />}
          {activeTab === 'food' && <FoodManagementView />}
          {activeTab === 'forecasting' && <ForecastingView />}
          {activeTab === 'simulator' && <SimulatorView />}
          {activeTab === 'inventory' && <InventoryView />}
          {activeTab === 'reports' && <ReportsView />}
        </div>
      </Layout>
    </CanteenProvider>
  );
}

export default App;
