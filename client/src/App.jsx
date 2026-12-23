import { useEffect, useState } from 'react';
import { Route, Routes } from 'react-router-dom';
import Navbar from './components/Navbar';
import DashboardPage from './pages/DashboardPage';
import TripEntryPage from './pages/TripEntryPage';
import GroupTravelPage from './pages/GroupTravelPage';
import ChaosPanelPage from './pages/ChaosPanelPage';
import { api } from './services/api';
import { captureCognitoHashToken } from './services/cognitoAuth';

function App() {
  const [health, setHealth] = useState(null);
  const [healthReady, setHealthReady] = useState(false);
  const [selectedJourneyId, setSelectedJourneyId] = useState('');
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [offlineMeta, setOfflineMeta] = useState({
    syncedAt: null,
    deadZoneActive: false,
  });

  useEffect(() => {
    captureCognitoHashToken();
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    const fetchHealth = () => {
      if (!navigator.onLine) {
        setHealthReady(true);
        return;
      }
      api
        .getHealth()
        .then((res) => setHealth(res))
        .catch(() => setHealth(null))
        .finally(() => setHealthReady(true));
    };

    fetchHealth();
    const interval = setInterval(fetchHealth, 15000);
    return () => clearInterval(interval);
  }, [isOnline]);

  return (
    <div className="min-h-screen bg-[#F3F6FA] text-slate-900 flex flex-col">
      <Navbar health={health} isOnline={isOnline} offlineMeta={offlineMeta} />

      <main className="flex-1 mx-auto max-w-6xl w-full px-4 py-6">
        <Routes>
          <Route
            path="/"
            element={
              <DashboardPage
                health={health}
                healthReady={healthReady}
                selectedJourneyId={selectedJourneyId}
                onSelectJourney={setSelectedJourneyId}
                isOnline={isOnline}
                onOfflineMetaChange={setOfflineMeta}
              />
            }
          />
          <Route
            path="/trip/new"
            element={<TripEntryPage health={health} onCreated={setSelectedJourneyId} />}
          />
          <Route
            path="/group"
            element={<GroupTravelPage selectedJourneyId={selectedJourneyId} />}
          />
          <Route path="/chaos" element={<ChaosPanelPage />} />
        </Routes>
      </main>

      <footer className="bg-[#071E42] text-slate-300 py-3.5 px-4 text-center text-xs border-t border-[#163B70]">
        <span className="font-semibold text-white">FOG MODE 2.0</span> · Connection-Aware Railway
        Intelligence Engine ·{' '}
        {health?.dataMode === 'LIVE'
          ? 'Live RailRadar + Open-Meteo Telemetry (Not an official IRCTC service)'
          : 'Simulated Telemetry Mode (Not an official IRCTC service)'}
      </footer>
    </div>
  );
}

export default App;
