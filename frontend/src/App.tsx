import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/layout/ProtectedRoute';
import { SidebarLayout } from './components/layout/SidebarLayout';
import { AuthProvider } from './context/AuthContext';
import { AlertsPage } from './pages/AlertsPage';
import { AuditPage } from './pages/AuditPage';
import { DashboardPage } from './pages/DashboardPage';
import { GraphPage } from './pages/GraphPage';
import { LoginPage } from './pages/LoginPage';
import { MatchingPage } from './pages/MatchingPage';
import { SimulatorPage } from './pages/SimulatorPage';
import { TransfersPage } from './pages/TransfersPage';

function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <ProtectedRoute>
      <SidebarLayout>{children}</SidebarLayout>
    </ProtectedRoute>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public Auth Routes */}
          <Route path="/login" element={<LoginPage initialMode="login" />} />
          <Route path="/register" element={<LoginPage initialMode="register" />} />

          {/* Main Dashboard */}
          <Route
            path="/"
            element={
              <AppShell>
                <DashboardPage />
              </AppShell>
            }
          />

          {/* F2 & F3 + Operational Batch & Transfers */}
          <Route
            path="/transfers"
            element={
              <AppShell>
                <TransfersPage />
              </AppShell>
            }
          />
          <Route path="/f2" element={<Navigate to="/transfers?tab=f2" replace />} />
          <Route path="/f3" element={<Navigate to="/transfers?tab=f3" replace />} />

          {/* F4 & F5 Mass Balance & Cycle Detection */}
          <Route
            path="/graph"
            element={
              <AppShell>
                <GraphPage />
              </AppShell>
            }
          />
          <Route path="/f4" element={<Navigate to="/graph?tab=f4" replace />} />
          <Route path="/f5" element={<Navigate to="/graph?tab=f5" replace />} />

          {/* F1 & F6 Hash Chain Ledger & Merkle Tree */}
          <Route
            path="/audit"
            element={
              <AppShell>
                <AuditPage />
              </AppShell>
            }
          />
          <Route path="/f1" element={<Navigate to="/audit?tab=f1" replace />} />
          <Route path="/f6" element={<Navigate to="/audit?tab=f6" replace />} />

          {/* F7 Statistical Anomalies (MAD) & Full Alerts */}
          <Route
            path="/alerts"
            element={
              <AppShell>
                <AlertsPage />
              </AppShell>
            }
          />
          <Route path="/f7" element={<Navigate to="/alerts" replace />} />

          {/* F9 Verified Supplier-Buyer Matching */}
          <Route
            path="/matching"
            element={
              <ProtectedRoute allowedRoles={['DAUR_ULANG', 'BRAND', 'REGULATOR']}>
                <SidebarLayout>
                  <MatchingPage />
                </SidebarLayout>
              </ProtectedRoute>
            }
          />
          <Route path="/f9" element={<Navigate to="/matching" replace />} />

          {/* F8 Fraud Simulator S1-S9 */}
          <Route
            path="/simulator"
            element={
              <AppShell>
                <SimulatorPage />
              </AppShell>
            }
          />
          <Route path="/f8" element={<Navigate to="/simulator" replace />} />

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
