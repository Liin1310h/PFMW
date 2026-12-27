import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  Outlet,
} from "react-router-dom";

import LoginPage from "./pages/auth/LoginPage";
import LayoutSkeleton from "./pages/LayoutSkeleton";
import { Toaster } from "react-hot-toast";
import ProtectedRoute from "./components/ProtectedRoute";
import AdminRoute from "./components/AdminRoute";
import { lazy, Suspense, useEffect } from "react";
import { NotificationProvider } from "./context/NotificationContext";
import AccountLockedModal from "./components/Auth/AccountLockedModal";
import AccountUnlockedModal from "./components/Auth/AccountUnlockedModal";
import ForecastSurveyGuard from "./components/Forecast/ForecastSurveyGuard";

// Tải trang khi cần để gói JS ban đầu nhỏ.
const RegisterPage = lazy(() => import("./pages/auth/RegisterPage"));
const Dashboard = lazy(() => import("./pages/user/Dashboard"));
const RecordPage = lazy(() => import("./pages/user/RecordPage"));
const History = lazy(() => import("./pages/user/History"));
const Analytics = lazy(() => import("./pages/user/Analytics"));
const CategoryManagement = lazy(() => import("./pages/user/CategoryManagement"));
const AccountManagement = lazy(() => import("./pages/user/AccountManagement"));
const BudgetPage = lazy(() => import("./pages/user/BudgetPage"));
const LoanPage = lazy(() => import("./pages/user/LoanPage"));
const AdminDashboardPage = lazy(() => import("./pages/admin/AdminDashboardPage"));
const AdminUsersPage = lazy(() => import("./pages/admin/AdminUserPage"));
const AdminCategoriesPage = lazy(() => import("./pages/admin/AdminCategoriesPage"));
const RecurringTransactionsPage = lazy(() => import("./pages/user/RecurringTransactionsPage"));
const ForecastSurveyPage = lazy(() => import("./pages/user/ForecastSurveyPage"));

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
            borderRadius: "8px",
            background: "rgb(var(--ink))",
            color: "rgb(var(--surface))",
            fontSize: "14px",
          },
        }}
      />

      <AccountLockedModal />
      <AccountUnlockedModal />
      <Suspense fallback={<LayoutSkeleton />}>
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
      </Suspense>
    </BrowserRouter>
  );
}

export default App;
