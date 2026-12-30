import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/common/ProtectedRoute';
import { useAuth } from './hooks/useAuth';
import { ROLES } from './utils/constants';
import Login from './pages/Login';
import SeniorOfficerWorkspace from './pages/SeniorOfficerWorkspace';
import VehicleInspectionModule from './pages/VehicleInspectionModule';

function RoleHomeRouter() {
  const { user } = useAuth();
  if (user?.role === ROLES.CHECK_POST_OFFICER) {
    return <VehicleInspectionModule />;
  }
  return <SeniorOfficerWorkspace />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Toaster
          position="top-right"
          toastOptions={{
            duration: 3500,
            style: {
              fontSize: '13px',
              borderRadius: '3px',
              background: '#3B2314',
              color: '#FAF3E7',
            },
            success: { iconTheme: { primary: '#16A34A', secondary: '#FFFFFF' } },
            error: { iconTheme: { primary: '#DC2626', secondary: '#FFFFFF' } },
          }}
        />
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <RoleHomeRouter />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
