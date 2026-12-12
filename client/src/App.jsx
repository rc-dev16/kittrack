import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import { ProtectedRoute } from './components/ProtectedRoute.jsx';
import { AppLayout } from './components/AppLayout.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { RegisterPage } from './pages/RegisterPage.jsx';
import { LandingPage } from './pages/LandingPage.jsx';
import { CatalogPage } from './pages/CatalogPage.jsx';
import { ItemDetailPage } from './pages/ItemDetailPage.jsx';
import { MyLoansPage } from './pages/MyLoansPage.jsx';
import { AdminDashboardPage } from './pages/AdminDashboardPage.jsx';
import { AdminInventoryPage } from './pages/AdminInventoryPage.jsx';
import { AdminLoansPage } from './pages/AdminLoansPage.jsx';
import { AdminUsersPage } from './pages/AdminUsersPage.jsx';

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          <Route element={<ProtectedRoute />}>
            <Route element={<AppLayout />}>
              <Route path="/catalog" element={<CatalogPage />} />
              <Route path="/items/:id" element={<ItemDetailPage />} />
              <Route path="/my-loans" element={<MyLoansPage />} />

              <Route element={<ProtectedRoute requiredRole="admin" />}>
                <Route path="/admin" element={<AdminDashboardPage />} />
                <Route path="/admin/inventory" element={<AdminInventoryPage />} />
                <Route path="/admin/loans" element={<AdminLoansPage />} />
                <Route path="/admin/users" element={<AdminUsersPage />} />
              </Route>
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/catalog" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
