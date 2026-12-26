import React from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Navbar from './components/Navbar';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import MemberApp from './pages/MemberApp';
import TrainerPortal from './pages/TrainerPortal';
import OwnerConsole from './pages/OwnerConsole';
import GymScreen from './pages/GymScreen';

function Protected({ roles, children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-10 text-center text-zinc-400">Loading Gym Freak…</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/app" replace />;
  return children;
}

function AppShell() {
  const location = useLocation();
  const isTv = location.pathname.startsWith('/gym-screen');
  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      {!isTv && <Navbar />}
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/gym-screen" element={<GymScreen />} />
        <Route
          path="/app"
          element={
            <Protected>
              <MemberApp />
            </Protected>
          }
        />
        <Route
          path="/trainer"
          element={
            <Protected roles={['trainer', 'owner']}>
              <TrainerPortal />
            </Protected>
          }
        />
        <Route
          path="/owner"
          element={
            <Protected roles={['owner']}>
              <OwnerConsole />
            </Protected>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppShell />
      </BrowserRouter>
    </AuthProvider>
  );
}
