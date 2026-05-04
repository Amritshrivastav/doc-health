const express = require('express');
const User = require('../models/User');
const Department = require('../models/Department');
const Appointment = require('../models/Appointment');
const DoctorSchedule = require('../models/DoctorSchedule');
const Queue = require('../models/Queue');
const { auth, authorize } = require('../middleware/auth');
const moment = require('moment');

const router = express.Router();

// @route   GET /api/admin/dashboard
// @desc    Get admin dashboard statistics
// @access  Private (Admin)
router.get('/dashboard', auth, authorize('admin'), async (req, res) => {
    try {
        const today = moment().startOf('day').toDate();
        const tomorrow = moment().add(1, 'day').startOf('day').toDate();
        const thisMonth = moment().startOf('month').toDate();
        const nextMonth = moment().add(1, 'month').startOf('month').toDate();

        // Today's statistics
        const todayAppointments = await Appointment.find({
            appointmentDate: { $gte: today, $lt: tomorrow }
        });

        const todayStats = {
            total: todayAppointments.length,
            completed: todayAppointments.filter(apt => apt.status === 'completed').length,
            scheduled: todayAppointments.filter(apt => apt.status === 'scheduled').length,
            cancelled: todayAppointments.filter(apt => apt.status === 'cancelled').length,
            noShow: todayAppointments.filter(apt => apt.status === 'no-show').length
        };

        // Monthly statistics
        const monthlyAppointments = await Appointment.find({
            appointmentDate: { $gte: thisMonth, $lt: nextMonth }
        });

        const monthlyStats = {
            total: monthlyAppointments.length,
            completed: monthlyAppointments.filter(apt => apt.status === 'completed').length,
            revenue: monthlyAppointments
                .filter(apt => apt.status === 'completed' && apt.paymentStatus === 'paid')
                .reduce((sum, apt) => sum + apt.consultationFee, 0)
        };

        // User statistics
        const totalUsers = await User.countDocuments();
        const totalDoctors = await User.countDocuments({ role: 'doctor', isActive: true });
        const totalPatients = await User.countDocuments({ role: 'patient', isActive: true });
        const totalDepartments = await Department.countDocuments({ isActive: true });

        // Active queues
        const activeQueues = await Queue.find({
            date: today,
            isActive: true
        }).populate('doctor', 'name specialization');

        // Top performing doctors (by completion rate)
        const doctorPerformance = await Appointment.aggregate([
            {
                $match: {
                    appointmentDate: { $gte: thisMonth, $lt: nextMonth },
                    status: { $in: ['completed', 'cancelled', 'no-show'] }
                }
            },
            {
                $group: {
                    _id: '$doctor',
                    total: { $sum: 1 },
                    completed: {
                        $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] }
                    },
                    revenue: {
                        $sum: {
                            $cond: [
                                { $and: [{ $eq: ['$status', 'completed'] }, { $eq: ['$paymentStatus', 'paid'] }] },
                                '$consultationFee',
                                0
                            ]
                        }
                    }
                }
            },
            {
                $addFields: {
                    completionRate: { $multiply: [{ $divide: ['$completed', '$total'] }, 100] }
                }
            },
            { $sort: { completionRate: -1 } },
            { $limit: 5 }
        ]);

        // Populate doctor details
        const topDoctors = await User.populate(doctorPerformance, {
            path: '_id',
            select: 'name specialization rating'
        });

        res.json({
            success: true,
            dashboard: {
                todayStats,
                monthlyStats,
                userStats: {
                    totalUsers,
                    totalDoctors,
                    totalPatients,
                    totalDepartments
                },
                activeQueues: activeQueues.map(queue => ({
                    doctor: queue.doctor,
                    waitingPatients: queue.totalWaitingPatients,
                    currentPosition: queue.currentPosition
                })),
                topDoctors: topDoctors.map(doc => ({
                    doctor: doc._id,
                    completionRate: Math.round(doc.completionRate),
                    totalAppointments: doc.total,
                    revenue: doc.revenue
                }))
            }
        });
    } catch (error) {
        console.error('Dashboard error:', error);
        res.status(500).json({ message: 'Error retrieving dashboard data' });
    }
});

// @route   GET /api/admin/users
// @desc    Get all users with filters
// @access  Private (Admin)
router.get('/users', auth, authorize('admin'), async (req, res) => {
    try {
        const { role, isActive, page = 1, limit = 20, search } = req.query;

        let query = {};

        if (role) query.role = role;
        if (isActive !== undefined) query.isActive = isActive === 'true';

        if (search) {
            query.$or = [
                { name: { $regex: search, $options: 'i' } },
                { email: { $regex: search, $options: 'i' } },
                { phone: { $regex: search, $options: 'i' } }
            ];
        }

        const users = await User.find(query)
            .select('-password')
            .populate('department', 'name')
            .sort({ createdAt: -1 })
            .limit(limit * 1)
            .skip((page - 1) * limit);

        const total = await User.countDocuments(query);

        res.json({
            success: true,
            users,
            pagination: {
                current: page,
                pages: Math.ceil(total / limit),
                total
            }
        });
    } catch (error) {
        console.error('Get users error:', error);
        res.status(500).json({ message: 'Error retrieving users' });
    }
});

// @route   PUT /api/admin/users/:id/status
// @desc    Update user status (activate/deactivate)
// @access  Private (Admin)
router.put('/users/:id/status', auth, authorize('admin'), async (req, res) => {
    try {
        const { isActive } = req.body;

        const user = await User.findByIdAndUpdate(
            req.params.id,
            { isActive },
            { new: true }
        ).select('-password');

        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }

        res.json({
            success: true,
            user,
            message: `User ${isActive ? 'activated' : 'deactivated'} successfully`
        });
    } catch (error) {
        console.error('Update user status error:', error);
        res.status(500).json({ message: 'Error updating user status' });
    }
});

// @route   GET /api/admin/departments
// @desc    Get all departments
// @access  Private (Admin)
router.get('/departments', auth, authorize('admin'), async (req, res) => {
    try {
        const departments = await Department.find()
            .populate('head', 'name email')
            .populate('doctors', 'name specialization rating')
            .sort({ name: 1 });

        res.json({
            success: true,
            departments
        });
    } catch (error) {
        console.error('Get departments error:', error);
        res.status(500).json({ message: 'Error retrieving departments' });
    }
});

// @route   POST /api/admin/departments
// @desc    Create new department
// @access  Private (Admin)
router.post('/departments', auth, authorize('admin'), async (req, res) => {
    try {
        const department = new Department(req.body);
        await department.save();

        const populatedDepartment = await Department.findById(department._id)
            .populate('head', 'name email')
            .populate('doctors', 'name specialization');

        res.status(201).json({
            success: true,
            department: populatedDepartment,
            message: 'Department created successfully'
        });
    } catch (error) {
        console.error('Create department error:', error);
        res.status(500).json({ message: 'Error creating department' });
    }
});

// @route   PUT /api/admin/departments/:id
// @desc    Update department
// @access  Private (Admin)
router.put('/departments/:id', auth, authorize('admin'), async (req, res) => {
    try {
        const department = await Department.findByIdAndUpdate(
            req.params.id,
            req.body,
            { new: true, runValidators: true }
        )
            .populate('head', 'name email')
            .populate('doctors', 'name specialization');

        if (!department) {
            return res.status(404).json({ message: 'Department not found' });
        }

        res.json({
            success: true,
            department,
            message: 'Department updated successfully'
        });
    } catch (error) {
        console.error('Update department error:', error);
        res.status(500).json({ message: 'Error updating department' });
    }
});

// @route   GET /api/admin/appointments
// @desc    Get all appointments with filters
// @access  Private (Admin)
router.get('/appointments', auth, authorize('admin'), async (req, res) => {
    try {
        const {
            status,
            doctorId,
            departmentId,
            startDate,
            endDate,
            page = 1,
            limit = 20
        } = req.query;

        let query = {};

        if (status) query.status = status;
        if (doctorId) query.doctor = doctorId;
        if (departmentId) query.department = departmentId;

        if (startDate && endDate) {
            query.appointmentDate = {
                $gte: new Date(startDate),
                $lte: new Date(endDate)
            };
        }

        const appointments = await Appointment.find(query)
            .populate('patient', 'name phone email')
            .populate('doctor', 'name specialization')
            .populate('department', 'name')
            .sort({ appointmentDate: -1, 'timeSlot.start': 1 })
            .limit(limit * 1)
            .skip((page - 1) * limit);

        const total = await Appointment.countDocuments(query);

        res.json({
            success: true,
            appointments,
            pagination: {
                current: page,
                pages: Math.ceil(total / limit),
                total
            }
        });
    } catch (error) {
        console.error('Get appointments error:', error);
        res.status(500).json({ message: 'Error retrieving appointments' });
    }
});

// @route   GET /api/admin/reports/analytics
// @desc    Get comprehensive analytics report
// @access  Private (Admin)
router.get('/reports/analytics', auth, authorize('admin'), async (req, res) => {
    try {
        const { startDate, endDate, departmentId } = req.query;

        const start = startDate ? new Date(startDate) : moment().subtract(30, 'days').toDate();
        const end = endDate ? new Date(endDate) : new Date();

        let appointmentQuery = {
            appointmentDate: { $gte: start, $lte: end }
        };

        if (departmentId) {
            appointmentQuery.department = departmentId;
        }

        // Appointment analytics
        const appointments = await Appointment.find(appointmentQuery);

        const appointmentAnalytics = {
            total: appointments.length,
            completed: appointments.filter(apt => apt.status === 'completed').length,
            cancelled: appointments.filter(apt => apt.status === 'cancelled').length,
            noShow: appointments.filter(apt => apt.status === 'no-show').length,
            revenue: appointments
                .filter(apt => apt.status === 'completed' && apt.paymentStatus === 'paid')
                .reduce((sum, apt) => sum + apt.consultationFee, 0)
        };

        appointmentAnalytics.completionRate =
            (appointmentAnalytics.completed / appointmentAnalytics.total * 100) || 0;
        appointmentAnalytics.cancellationRate =
            (appointmentAnalytics.cancelled / appointmentAnalytics.total * 100) || 0;
        appointmentAnalytics.noShowRate =
            (appointmentAnalytics.noShow / appointmentAnalytics.total * 100) || 0;

        // Department-wise breakdown
        const departmentStats = await Appointment.aggregate([
            { $match: appointmentQuery },
            {
                $group: {
                    _id: '$department',
                    total: { $sum: 1 },
                    completed: {
                        $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] }
                    },
                    revenue: {
                        $sum: {
                            $cond: [
                                { $and: [{ $eq: ['$status', 'completed'] }, { $eq: ['$paymentStatus', 'paid'] }] },
                                '$consultationFee',
                                0
                            ]
                        }
                    }
                }
            }
        ]);

        const populatedDepartmentStats = await Department.populate(departmentStats, {
            path: '_id',
            select: 'name'
        });

        // Daily trends
        const dailyTrends = await Appointment.aggregate([
            { $match: appointmentQuery },
            {
                $group: {
                    _id: {
                        $dateToString: { format: '%Y-%m-%d', date: '$appointmentDate' }
                    },
                    total: { $sum: 1 },
                    completed: {
                        $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] }
                    }
                }
            },
            { $sort: { _id: 1 } }
        ]);

        // AI optimization impact
        const aiOptimizedAppointments = appointments.filter(apt => apt.aiScore > 0);
        const aiImpact = {
            optimizedCount: aiOptimizedAppointments.length,
            optimizationRate: (aiOptimizedAppointments.length / appointments.length * 100) || 0,
            averageAIScore: aiOptimizedAppointments.reduce((sum, apt) =>
                sum + apt.aiScore, 0) / aiOptimizedAppointments.length || 0
        };

        res.json({
            success: true,
            analytics: {
                appointmentAnalytics,
                departmentStats: populatedDepartmentStats,
                dailyTrends,
                aiImpact,
                reportPeriod: {
                    start,
                    end,
                    days: moment(end).diff(moment(start), 'days') + 1
                }
            }
        });
    } catch (error) {
        console.error('Analytics report error:', error);
        res.status(500).json({ message: 'Error generating analytics report' });
    }
});

// @route   POST /api/admin/bulk-actions/notify-patients
// @desc    Send bulk notifications to patients
// @access  Private (Admin)
router.post('/bulk-actions/notify-patients', auth, authorize('admin'), async (req, res) => {
    try {
        const { appointmentIds, message, type } = req.body;

        if (!appointmentIds || !Array.isArray(appointmentIds) || appointmentIds.length === 0) {
            return res.status(400).json({ message: 'Appointment IDs are required' });
        }

        const appointments = await Appointment.find({
            _id: { $in: appointmentIds }
        }).populate('patient', 'name phone email');

        const notifications = [];
        const failed = [];

        for (const appointment of appointments) {
            try {
                // Here you would implement actual notification service
                // For now, we'll just simulate the notification

                const notification = {
                    appointmentId: appointment._id,
                    patientName: appointment.patient.name,
                    phone: appointment.patient.phone,
                    email: appointment.patient.email,
                    message,
                    type,
                    status: 'sent',
                    sentAt: new Date()
                };

                // Add to appointment's reminder history
                appointment.remindersSent.push({
                    type,
                    sentAt: new Date(),
                    status: 'sent'
                });

                await appointment.save();
                notifications.push(notification);

            } catch (error) {
                failed.push({
                    appointmentId: appointment._id,
                    patientName: appointment.patient?.name || 'Unknown',
                    error: error.message
                });
            }
        }

        res.json({
            success: true,
            notifications,
            failed,
            totalProcessed: appointments.length,
            successRate: (notifications.length / appointments.length) * 100
        });
    } catch (error) {
        console.error('Bulk notify error:', error);
        res.status(500).json({ message: 'Error sending bulk notifications' });
    }
});

// @route   GET /api/admin/system-health
// @desc    Get system health metrics
// @access  Private (Admin)
router.get('/system-health', auth, authorize('admin'), async (req, res) => {
    try {
        const now = new Date();
        const last24Hours = moment().subtract(24, 'hours').toDate();

        // Database health
        const dbStats = {
            totalUsers: await User.countDocuments(),
            activeUsers: await User.countDocuments({ isActive: true }),
            totalAppointments: await Appointment.countDocuments(),
            recentAppointments: await Appointment.countDocuments({
                createdAt: { $gte: last24Hours }
            })
        };

        // Queue health
        const activeQueues = await Queue.countDocuments({
            date: { $gte: moment().startOf('day').toDate() },
            isActive: true
        });

        const queueHealth = {
            activeQueues,
            averageWaitingPatients: await Queue.aggregate([
                {
                    $match: {
                        date: { $gte: moment().startOf('day').toDate() },
                        isActive: true
                    }
                },
                {
                    $group: {
                        _id: null,
                        avgWaiting: { $avg: '$totalWaitingPatients' }
                    }
                }
            ])
        };

        // Performance metrics
        const performanceMetrics = {
            appointmentCompletionRate: await Appointment.aggregate([
                {
                    $match: {
                        appointmentDate: { $gte: last24Hours },
                        status: { $in: ['completed', 'cancelled', 'no-show'] }
                    }
                },
                {
                    $group: {
                        _id: null,
                        total: { $sum: 1 },
                        completed: {
                            $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] }
                        }
                    }
                },
                {
                    $project: {
                        completionRate: { $multiply: [{ $divide: ['$completed', '$total'] }, 100] }
                    }
                }
            ])
        };

        res.json({
            success: true,
            systemHealth: {
                status: 'healthy', // This would be calculated based on various metrics
                timestamp: now,
                dbStats,
                queueHealth,
                performanceMetrics: performanceMetrics[0] || { completionRate: 0 }
            }
        });
    } catch (error) {
        console.error('System health error:', error);
        res.status(500).json({ message: 'Error retrieving system health' });
    }
});

module.exports = router;