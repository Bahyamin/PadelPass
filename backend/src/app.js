import cookieParser from 'cookie-parser';
import express from 'express';
import { errorHandler, notFound } from './middlewares/errorHandler.js';
import adminRoutes from './modules/admin/admin.routes.js';
import adminCourtsRoutes from './modules/courts/adminCourts.routes.js';
import staffAccountsRoutes from './modules/users/staffAccounts.routes.js';
import authRoutes from './modules/auth/auth.routes.js';
import bookingDetailsRoutes from './modules/bookings/bookingDetails.routes.js';
import bookingsRoutes from './modules/bookings/bookings.routes.js';
import myBookingsRoutes from './modules/bookings/myBookings.routes.js';
import staffBookingsRoutes from './modules/bookings/staffBookings.routes.js';
import healthRoutes from './modules/health/health.routes.js';
import courtsRoutes from './modules/courts/courts.routes.js';
import inventoryRoutes from './modules/equipment/inventory.routes.js';
import historyRoutes from './modules/rentals/history.routes.js';
import equipmentRoutes from './modules/equipment/equipment.routes.js';
import planningRoutes from './modules/planning/planning.routes.js';
import dashboardRoutes from './modules/dashboard/dashboard.routes.js';
import rentalsRoutes from './modules/rentals/rentals.routes.js';
import paymentRoutes from './modules/bookings/payment.routes.js';
import usersRoutes from './modules/users/users.routes.js';

const app = express();

app.use(express.json());
app.use(cookieParser()); // fills req.cookies, used by the authenticate middleware

// One router per module (SDD 3.2), all under /api.
app.use('/api', courtsRoutes);
app.use('/api/equipment', equipmentRoutes);
app.use('/api/health', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api', bookingsRoutes);
app.use('/api', staffBookingsRoutes);
app.use('/api', myBookingsRoutes);
// After myBookingsRoutes: GET /bookings/me must not be read as /bookings/:id.
app.use('/api', bookingDetailsRoutes);
app.use('/api/users', usersRoutes);
// Before adminRoutes, which refuses every role but ADMIN on /api/admin.
app.use('/api/admin', inventoryRoutes);
app.use('/api/admin', historyRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/admin', adminCourtsRoutes);
app.use('/api/admin', staffAccountsRoutes);
app.use('/api/admin', dashboardRoutes);
app.use('/api/staff', planningRoutes);
app.use('/api/staff', rentalsRoutes);
app.use('/api/staff', paymentRoutes);

app.use('/api', notFound);
app.use(errorHandler);

export default app;
