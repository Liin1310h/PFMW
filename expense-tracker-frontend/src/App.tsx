import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  Outlet,
} from "react-router-dom";

import LoginPage from "./pages/auth/LoginPage";
import RegisterPage from "./pages/auth/RegisterPage";
import Dashboard from "./pages/user/Dashboard";
import RecordPage from "./pages/user/RecordPage";
import History from "./pages/user/History";
import Analytics from "./pages/user/Analytics";
import LayoutSkeleton from "./pages/LayoutSkeleton";
import CategoryManagement from "./pages/user/CategoryManagement";
import AccountManagement from "./pages/user/AccountManagement";
import { Toaster } from "react-hot-toast";
import BudgetPage from "./pages/user/BudgetPage";
import LoanPage from "./pages/user/LoanPage";
import ProtectedRoute from "./components/ProtectedRoute";
import AdminRoute from "./components/AdminRoute";
import AdminDashboardPage from "./pages/admin/AdminDashboardPage";
import AdminUsersPage from "./pages/admin/AdminUserPage";
import AdminCategoriesPage from "./pages/admin/AdminCategoriesPage";
import { useEffect } from "react";
import { NotificationProvider } from "./context/NotificationContext";
import AccountLockedModal from "./components/Auth/AccountLockedModal";
import AccountUnlockedModal from "./components/Auth/AccountUnlockedModal";
import RecurringTransactionsPage from "./pages/user/RecurringTransactionsPage";
import ForecastSurveyPage from "./pages/user/ForecastSurveyPage";
import ForecastSurveyGuard from "./components/Forecast/ForecastSurveyGuard";

function NotificationScope() {
  return (
    <NotificationProvider>
      <Outlet />
    </NotificationProvider>
  );
}

function App() {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("message", (event) => {
        if (event.data?.type === "NAVIGATE") {
          // Lưu vào sessionStorage để sau login đọc lại
          sessionStorage.setItem("pendingRedirect", event.data.url);
        }
      });
    }
  }, []);
  return (
    <BrowserRouter>
      <Toaster
        position="top-center"
        reverseOrder={false}
        toastOptions={{
          duration: 3000,
          style: {
            borderRadius: "1rem",
            background: "#333",
            color: "#fff",
            fontSize: "14px",
            fontWeight: "bold",
          },
        }}
      />

      <AccountLockedModal />
      <AccountUnlockedModal />
      <Routes>
        <Route path="/" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/login" element={<LoginPage />}></Route>
        <Route path="/loading" element={<LayoutSkeleton />}></Route>
        <Route element={<ProtectedRoute />}>
          <Route element={<NotificationScope />}>
            <Route path="/onboarding" element={<ForecastSurveyPage />} />
            <Route element={<ForecastSurveyGuard />}>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/addExpense" element={<RecordPage />}></Route>
              <Route path="/history" element={<History />}></Route>
              <Route
                path="/categoryManager"
                element={<CategoryManagement />}
              ></Route>
              <Route
                path="/accountManager"
                element={<AccountManagement />}
              ></Route>
              <Route path="/budget" element={<BudgetPage />}></Route>
              <Route path="/loan" element={<LoanPage />}></Route>
              <Route path="/analytics" element={<Analytics />}></Route>
              <Route
                path="/recurring-transactions"
                element={<RecurringTransactionsPage />}
              />
            </Route>
          </Route>
        </Route>

        {/* Admin */}
        <Route element={<AdminRoute />}>
          <Route element={<NotificationScope />}>
            <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
            <Route path="/admin/users" element={<AdminUsersPage />} />
            <Route path="/admin/categories" element={<AdminCategoriesPage />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
