import { Navigate, Route, Routes, useLocation } from 'react-router';
import RequireAuth from './auth/RequireAuth.jsx';
import { ADMIN, EQUIPMENT_MANAGER, STAFF } from './auth/roles.js';
import Header from './components/Header.jsx';
import AdminCourts from './pages/AdminCourts.jsx';
import AdminSettings from './pages/AdminSettings.jsx';
import AdminStaff from './pages/AdminStaff.jsx';
import Availability from './pages/Availability.jsx';
import BookingDetails from './pages/BookingDetails.jsx';
import BookingEquipment from './pages/BookingEquipment.jsx';
import ChangeBooking from './pages/ChangeBooking.jsx';
import Dashboard from './pages/Dashboard.jsx';
import EquipmentInventory from './pages/EquipmentInventory.jsx';
import Home from './pages/Home.jsx';
import Login from './pages/Login.jsx';
import MyBookings from './pages/MyBookings.jsx';
import PickUpEquipment from './pages/PickUpEquipment.jsx';
import ReturnEquipment from './pages/ReturnEquipment.jsx';
import Planning from './pages/Planning.jsx';
import Profile from './pages/Profile.jsx';
import Register from './pages/Register.jsx';
import { ItemHistory, PlayerHistory } from './pages/RentalHistory.jsx';
import RentEquipment from './pages/RentEquipment.jsx';
import StaffBooking from './pages/StaffBooking.jsx';
import ForgotPassword from './pages/ForgotPassword.jsx';
import ResetPassword from './pages/ResetPassword.jsx';
import VerifyEmail from './pages/VerifyEmail.jsx';

// The booking form now lives in the panel of /book: an old /book/new link
// (with ?date=&courtId=&start=) opens /book with the same slot chosen.
function BookNewRedirect() {
  const { search } = useLocation();
  return <Navigate to={`/book${search}`} replace />;
}

// Pages of the app (SDD 5.2), under the header shared by every page.
export default function App() {
  return (
    <>
      <Header />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/register" element={<Register />} />
        <Route path="/equipment" element={<RentEquipment />} />
        <Route path="/login" element={<Login />} />
        <Route path="/verify-email" element={<VerifyEmail />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/book" element={<Availability />} />
        <Route path="/book/new" element={<BookNewRedirect />} />
        <Route
          path="/my-bookings"
          element={
            <RequireAuth>
              <MyBookings />
            </RequireAuth>
          }
        />
        <Route
          path="/my-bookings/:id/equipment"
          element={
            <RequireAuth>
              <BookingEquipment />
            </RequireAuth>
          }
        />
        <Route
          path="/bookings/:id/change"
          element={
            <RequireAuth>
              <ChangeBooking />
            </RequireAuth>
          }
        />
        <Route
          path="/profile"
          element={
            <RequireAuth>
              <Profile />
            </RequireAuth>
          }
        />
        <Route
          path="/admin/settings"
          element={
            <RequireAuth roles={ADMIN}>
              <AdminSettings />
            </RequireAuth>
          }
        />
        <Route
          path="/admin/equipment"
          element={
            <RequireAuth roles={EQUIPMENT_MANAGER}>
              <EquipmentInventory />
            </RequireAuth>
          }
        />
        <Route
          path="/admin/equipment/items/:id/history"
          element={
            <RequireAuth roles={EQUIPMENT_MANAGER}>
              <ItemHistory />
            </RequireAuth>
          }
        />
        <Route
          path="/admin/players/:id/rentals"
          element={
            <RequireAuth roles={EQUIPMENT_MANAGER}>
              <PlayerHistory />
            </RequireAuth>
          }
        />
        <Route
          path="/admin/courts"
          element={
            <RequireAuth roles={ADMIN}>
              <AdminCourts />
            </RequireAuth>
          }
        />
        <Route
          path="/admin/staff"
          element={
            <RequireAuth roles={ADMIN}>
              <AdminStaff />
            </RequireAuth>
          }
        />
        <Route
          path="/admin/dashboard"
          element={
            <RequireAuth roles={ADMIN}>
              <Dashboard />
            </RequireAuth>
          }
        />
        <Route
          path="/staff/planning"
          element={
            <RequireAuth roles={STAFF}>
              <Planning />
            </RequireAuth>
          }
        />
        <Route
          path="/staff/book"
          element={
            <RequireAuth roles={STAFF}>
              <StaffBooking />
            </RequireAuth>
          }
        />
        <Route
          path="/staff/bookings/:id"
          element={
            <RequireAuth roles={STAFF}>
              <BookingDetails />
            </RequireAuth>
          }
        />
        <Route
          path="/staff/bookings/:id/pick-up"
          element={
            <RequireAuth roles={STAFF}>
              <PickUpEquipment />
            </RequireAuth>
          }
        />
        <Route
          path="/staff/bookings/:id/return"
          element={
            <RequireAuth roles={STAFF}>
              <ReturnEquipment />
            </RequireAuth>
          }
        />
      </Routes>
    </>
  );
}
