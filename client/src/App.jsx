import { useEffect, useState } from 'react';
import { Route, Routes } from 'react-router-dom';
import Navbar from './components/Navbar';
import DashboardPage from './pages/DashboardPage';
import TripEntryPage from './pages/TripEntryPage';
import GroupTravelPage from './pages/GroupTravelPage';
import ChaosPanelPage from './pages/ChaosPanelPage';
import { api } from './services/api';

function App() {
  const [health, setHealth] = useState(null);
  const [selectedJourneyId, setSelectedJourneyId] = useState('');

  useEffect(() => {
    const fetchHealth = () => {
      api
        .getHealth()
        .then((res) => setHealth(res))
        .catch(() => setHealth(null));
    };

    fetchHealth();
    const interval = setInterval(fetchHealth, 15000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <Navbar health={health} />

      <main className="flex-1 mx-auto max-w-6xl w-full px-4 py-6">
        <Routes>
          <Route
            path="/"
            element={
              <DashboardPage
                selectedJourneyId={selectedJourneyId}
                onSelectJourney={setSelectedJourneyId}
              />
            }
          />
          <Route
            path="/trip/new"
            element={<TripEntryPage onCreated={setSelectedJourneyId} />}
          />
          <Route
            path="/group"
            element={<GroupTravelPage selectedJourneyId={selectedJourneyId} />}
          />
          <Route path="/chaos" element={<ChaosPanelPage />} />
        </Routes>
      </main>

      <footer className="border-t border-slate-900 py-3 px-4 text-center text-xs text-slate-500">
        FOG MODE 2.0 · Hackathon Prototype · Simulated Railway Telemetry Mode (Not an official IRCTC
        safety system)
      </footer>
    </div>
  );
}

export default App;
