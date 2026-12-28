import { Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import ProtectedRoute from './components/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import AdminLayout from './layouts/AdminLayout';
import StudentLayout from './layouts/StudentLayout';

// Auth
import LoginPage from './pages/auth/LoginPage';
import RegisterPage from './pages/auth/RegisterPage';

// Admin Pages
import AdminDashboard from './pages/admin/AdminDashboard';
import {
  AdminAnnouncementsPage,
  AdminFeedbackPage,
  AdminReportsPage,
  AdminSettingsPage,
  AdminVotingPage,
} from './pages/admin/AdminEngagementPages';
import DemandEstimationPage from './pages/admin/DemandEstimationPage';
import FoodManagementPage from './pages/admin/FoodManagementPage';
import HostelAttendancePage from './pages/admin/HostelAttendancePage';
import InventoryPage from './pages/admin/InventoryPage';
import KitchenDisplayPage from './pages/admin/KitchenDisplayPage';
import OrdersManagementPage from './pages/admin/OrdersManagementPage';
import StudentManagementPage from './pages/admin/StudentManagementPage';
import WastagePage from './pages/admin/WastagePage';
import WeeklyMenuPlannerPage from './pages/admin/WeeklyMenuPlannerPage';

// Student Pages
import CartPage from './pages/student/CartPage';
import ExploreFoodPage from './pages/student/ExploreFoodPage';
import HostelMessPage from './pages/student/HostelMessPage';
import MyOrdersPage from './pages/student/MyOrdersPage';
import {
  StudentFeedbackPage,
  StudentNotificationsPage,
  StudentProfilePage,
  StudentVotingPage,
} from './pages/student/StudentEngagementPages';
import StudentHomePage from './pages/student/StudentHomePage';
import StudentWeeklyMenuPage from './pages/student/StudentWeeklyMenuPage';

export default function App() {
  return (
    <AuthProvider>
      <CartProvider>
        <Toaster position="top-right" richColors closeButton />
        <Routes>
          {/* Public Auth Routes */}
          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route path="/login" element={<LoginPage defaultPortal="student" />} />
          <Route path="/admin/login" element={<LoginPage defaultPortal="admin" />} />
          <Route path="/register" element={<RegisterPage />} />

          {/* Protected Admin Routes */}
          <Route
            path="/admin"
            element={
              <ProtectedRoute role="admin">
                <AdminLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<AdminDashboard />} />
            <Route path="food" element={<FoodManagementPage />} />
            <Route path="students" element={<StudentManagementPage />} />
            <Route path="attendance" element={<HostelAttendancePage />} />
            <Route path="weekly-menu" element={<WeeklyMenuPlannerPage />} />
            <Route path="orders" element={<OrdersManagementPage />} />
            <Route path="kitchen" element={<KitchenDisplayPage />} />
            <Route path="demand" element={<DemandEstimationPage />} />
            <Route path="inventory" element={<InventoryPage />} />
            <Route path="wastage" element={<WastagePage />} />
            <Route path="voting" element={<AdminVotingPage />} />
            <Route path="feedback" element={<AdminFeedbackPage />} />
            <Route path="announcements" element={<AdminAnnouncementsPage />} />
            <Route path="reports" element={<AdminReportsPage />} />
            <Route path="settings" element={<AdminSettingsPage />} />
          </Route>

          {/* Protected Student Routes */}
          <Route
            path="/student"
            element={
              <ProtectedRoute role="student">
                <StudentLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="home" replace />} />
            <Route path="home" element={<StudentHomePage />} />
            <Route path="explore" element={<ExploreFoodPage />} />
            <Route path="hostel-mess" element={<HostelMessPage />} />
            <Route path="weekly-menu" element={<StudentWeeklyMenuPage />} />
            <Route path="cart" element={<CartPage />} />
            <Route path="orders" element={<MyOrdersPage />} />
            <Route path="voting" element={<StudentVotingPage />} />
            <Route path="notifications" element={<StudentNotificationsPage />} />
            <Route path="feedback" element={<StudentFeedbackPage />} />
            <Route path="profile" element={<StudentProfilePage />} />
          </Route>

          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </CartProvider>
    </AuthProvider>
  );
}
