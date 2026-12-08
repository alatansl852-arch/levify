import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth, UserRole } from "./contexts/AuthContext";
import { LeaveProvider } from "./contexts/LeaveContext";
import LoginPage from "./pages/LoginPage";
import DashboardPage from "./pages/DashboardPage";
import ApplyLeavePage from "./pages/ApplyLeavePage";
import LeaveHistoryPage from "./pages/LeaveHistoryPage";
import LeaveBalancePage from "./pages/LeaveBalancePage";
import PendingRequestsPage from "./pages/PendingRequestsPage";
import MonetizationPage from "./pages/MonetizationPage";
import EmployeesPage from "./pages/EmployeesPage";
import HistoryPage from "./pages/AllRequestsPage";
import ProfilePage from "./pages/ProfilePage";
import PrintLeaveForm from "./pages/PrintLeaveForm";
import AdminAccountsPage from "./pages/AdminAccountsPage";
import FacultyDocumentsPage from "./pages/FacultyDocumentsPage";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

/**
 * Requires login. If `roles` is given, only those roles may open the page;
 * everyone else is sent back to their dashboard.
 */
function ProtectedRoute({ children, roles }: { children: React.ReactNode; roles?: UserRole[] }) {
  const { isAuthenticated, user } = useAuth();

  if (!isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  if (roles && user && !roles.includes(user.role)) {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
}

const EMPLOYEES: UserRole[] = ["staff", "faculty"];
const APPROVERS: UserRole[] = ["hr", "ovcaa", "ovcaf"];

function AppRoutes() {
  const { isAuthenticated } = useAuth();

  return (
    <Routes>
      {/* Login */}
      <Route path="/" element={isAuthenticated ? <Navigate to="/dashboard" replace /> : <LoginPage />} />
      <Route path="/login" element={isAuthenticated ? <Navigate to="/dashboard" replace /> : <LoginPage />} />

      {/* Everyone */}
      <Route path="/dashboard" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
      <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />

      {/* Employees (faculty and staff) */}
      <Route path="/apply-leave" element={<ProtectedRoute roles={EMPLOYEES}><ApplyLeavePage /></ProtectedRoute>} />
      <Route path="/leave-history" element={<ProtectedRoute roles={EMPLOYEES}><LeaveHistoryPage /></ProtectedRoute>} />
      <Route path="/leave-balance" element={<ProtectedRoute roles={EMPLOYEES}><LeaveBalancePage /></ProtectedRoute>} />

      {/* Faculty only — Special Order gallery */}
      <Route path="/my-special-orders" element={<ProtectedRoute roles={["faculty"]}><FacultyDocumentsPage /></ProtectedRoute>} />

      {/* Approvers */}
      <Route path="/pending-requests" element={<ProtectedRoute roles={APPROVERS}><PendingRequestsPage /></ProtectedRoute>} />
      <Route path="/monetization" element={<ProtectedRoute roles={APPROVERS}><MonetizationPage /></ProtectedRoute>} />
      <Route path="/all-requests" element={<ProtectedRoute roles={APPROVERS}><HistoryPage /></ProtectedRoute>} />
      <Route path="/employees" element={<ProtectedRoute roles={APPROVERS}><EmployeesPage /></ProtectedRoute>} />

      {/* Admin only — account management */}
      <Route path="/admin/accounts" element={<ProtectedRoute roles={["admin"]}><AdminAccountsPage /></ProtectedRoute>} />

      {/* Printable CSC leave form, opened after final approval */}
      <Route path="/print-leave/:id" element={<ProtectedRoute><PrintLeaveForm /></ProtectedRoute>} />

      {/* 404 */}
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <BrowserRouter>
      <AuthProvider>
        <LeaveProvider>
          <TooltipProvider>
            <Toaster />
            <Sonner />
            <AppRoutes />
          </TooltipProvider>
        </LeaveProvider>
      </AuthProvider>
    </BrowserRouter>
  </QueryClientProvider>
);

export default App;