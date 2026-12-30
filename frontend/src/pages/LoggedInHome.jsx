import { useNavigate } from 'react-router-dom';
import { LogOut, ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import AuthLayout from '../layouts/AuthLayout';
import { useAuth } from '../hooks/useAuth';
import { ROLES } from '../utils/constants';

const getDisplayRoleLabel = (role) => {
  if (role === ROLES.CHECK_POST_OFFICER) return 'Check Post Officer';
  if (role === ROLES.DISTRICT_OFFICER) return 'District Officer';
  return 'Senior Officer';
};

export default function LoggedInHome() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const roleLabel = getDisplayRoleLabel(user?.role);

  const handleLogout = async () => {
    await logout();
    toast.success('Logged out successfully.');
    navigate('/login', { replace: true });
  };

  return (
    <AuthLayout>
      <div className="mx-auto w-full max-w-md rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 p-8 text-center shadow-card">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-sm border border-[#3E2723] bg-[#4E342E] text-white">
          <ShieldCheck className="h-6 w-6" />
        </div>

        <h1 className="text-xl font-bold text-[#3E2723]">Logged in as {roleLabel}</h1>

        <p className="mt-2 text-sm text-[#5D4037]">
          {user?.fullName || user?.username}
        </p>
        {(user?.email || user?.username) && (
          <p className="mt-0.5 font-mono text-xs text-[#8D6E63]">
            {user?.email || user?.username}
          </p>
        )}

        <button
          type="button"
          onClick={handleLogout}
          className="mt-6 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-sm bg-[#4E342E] px-4 py-2.5 text-sm font-bold text-white shadow-md transition-colors hover:bg-[#3E2723]"
        >
          <LogOut className="h-4 w-4" />
          Logout
        </button>
      </div>
    </AuthLayout>
  );
}
