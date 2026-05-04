const express = require('express');
const Appointment = require('../models/Appointment');
const DoctorSchedule = require('../models/DoctorSchedule');
const Queue = require('../models/Queue');
const User = require('../models/User');
const AIOptimizer = require('../services/aiOptimizer');
const { auth, authorize } = require('../middleware/auth');
const moment = require('moment');

const router = express.Router();

// @route   GET /api/appointments/ai-recommendations
// @desc    Get AI-based appointment slot recommendations
// @access  Private (Patient)
router.get('/ai-recommendations', auth, async (req, res) => {
    try {
        const { doctorId, preferredDate, appointmentType } = req.query;

        if (!doctorId || !preferredDate || !appointmentType) {
            return res.status(400).json({
                message: 'Doctor ID, preferred date, and appointment type are required'
            });
        }

        const recommendations = await AIOptimizer.recommendTimeSlots(
            req.user.id,
            doctorId,
            new Date(preferredDate),
            appointmentType
        );

        res.json({
            success: true,
            recommendations,
            message: 'AI-optimized time slots retrieved successfully'
        });
    } catch (error) {
        console.error('AI recommendations error:', error);
        res.status(500).json({ message: 'Error getting AI recommendations' });
    }
});

// @route   POST /api/appointments
// @desc    Book new appointment with AI optimization
// @access  Private (Patient)
router.post('/', auth, authorize('patient'), async (req, res) => {
    try {
        const {
            doctorId,
            departmentId,
            appointmentDate,
            timeSlot,
            type,
            priority,
            reason,
            symptoms
        } = req.body;

        // Validate doctor availability
        const schedule = await DoctorSchedule.findOne({
            doctor: doctorId,
            date: new Date(appointmentDate)
        });

        if (!schedule) {
            return res.status(400).json({ message: 'Doctor not available on selected date' });
        }

        const slot = schedule.timeSlots.find(s =>
            s.start === timeSlot.start && s.end === timeSlot.end
        );

        if (!slot || !slot.isAvailable || slot.isBooked) {
            return res.status(400).json({ message: 'Selected time slot is not available' });
        }

        // Get doctor details for consultation fee
        const doctor = await User.findById(doctorId);

        // Calculate AI score and priority
        const doctorWorkload = await AIOptimizer.calculateDoctorWorkload(doctorId, new Date(appointmentDate));
        const waitingTime = 0; // New appointment
        const aiScore = AIOptimizer.calculatePriorityScore(
            { priority, type },
            doctorWorkload,
            waitingTime
        );

        // Create appointment
        const appointment = new Appointment({
            patient: req.user.id,
            doctor: doctorId,
            department: departmentId,
            appointmentDate: new Date(appointmentDate),
            timeSlot,
            type,
            priority: priority || 'medium',
            reason,
            symptoms: symptoms || [],
            consultationFee: doctor.consultationFee,
            aiScore,
            urgencyScore: aiScore * 0.6 // 60% of AI score for urgency
        });

        await appointment.save();

        // Update doctor schedule
        slot.isBooked = true;
        slot.appointment = appointment._id;
        slot.currentPatients += 1;
        await schedule.save();

        // Add to queue
        await this.addToQueue(doctorId, departmentId, appointmentDate, appointment._id);

        // Emit real-time update
        req.io.to(`queue-${doctorId}`).emit('appointment-booked', {
            appointment: appointment._id,
            doctor: doctorId,
            timeSlot
        });

        const populatedAppointment = await Appointment.findById(appointment._id)
            .populate('doctor', 'name specialization')
            .populate('department', 'name')
            .populate('patient', 'name phone');

        res.status(201).json({
            success: true,
            appointment: populatedAppointment,
            message: 'Appointment booked successfully'
        });
    } catch (error) {
        console.error('Appointment booking error:', error);
        res.status(500).json({ message: 'Error booking appointment' });
    }
});

// @route   GET /api/appointments/my-appointments
// @desc    Get user's appointments
// @access  Private
router.get('/my-appointments', auth, async (req, res) => {
    try {
        const { status, startDate, endDate } = req.query;

        let query = {};

        if (req.user.role === 'patient') {
            query.patient = req.user.id;
        } else if (req.user.role === 'doctor') {
            query.doctor = req.user.id;
        }

        if (status) {
            query.status = status;
        }

        if (startDate && endDate) {
            query.appointmentDate = {
                $gte: new Date(startDate),
                $lte: new Date(endDate)
            };
        }

        const appointments = await Appointment.find(query)
            .populate('doctor', 'name specialization rating')
            .populate('patient', 'name phone')
            .populate('department', 'name')
            .sort({ appointmentDate: 1, 'timeSlot.start': 1 });

        res.json({
            success: true,
            appointments
        });
    } catch (error) {
        console.error('Get appointments error:', error);
        res.status(500).json({ message: 'Error retrieving appointments' });
    }
});

// @route   PUT /api/appointments/:id/reschedule
// @desc    Reschedule appointment with AI optimization
// @access  Private
router.put('/:id/reschedule', auth, async (req, res) => {
    try {
        const { appointmentDate, timeSlot, reason } = req.body;

        const appointment = await Appointment.findById(req.params.id);

        if (!appointment) {
            return res.status(404).json({ message: 'Appointment not found' });
        }

        // Check authorization
        if (req.user.role === 'patient' && appointment.patient.toString() !== req.user.id) {
            return res.status(403).json({ message: 'Not authorized' });
        }

        if (req.user.role === 'doctor' && appointment.doctor.toString() !== req.user.id) {
            return res.status(403).json({ message: 'Not authorized' });
        }

        // Store previous appointment details
        const previousDate = appointment.appointmentDate;
        const previousTimeSlot = appointment.timeSlot;

        // Free up the old slot
        const oldSchedule = await DoctorSchedule.findOne({
            doctor: appointment.doctor,
            date: previousDate
        });

        if (oldSchedule) {
            const oldSlot = oldSchedule.timeSlots.find(s =>
                s.start === previousTimeSlot.start && s.end === previousTimeSlot.end
            );
            if (oldSlot) {
                oldSlot.isBooked = false;
                oldSlot.appointment = null;
                oldSlot.currentPatients = Math.max(0, oldSlot.currentPatients - 1);
                await oldSchedule.save();
            }
        }

        // Check new slot availability
        const newSchedule = await DoctorSchedule.findOne({
            doctor: appointment.doctor,
            date: new Date(appointmentDate)
        });

        if (!newSchedule) {
            return res.status(400).json({ message: 'Doctor not available on selected date' });
        }

        const newSlot = newSchedule.timeSlots.find(s =>
            s.start === timeSlot.start && s.end === timeSlot.end
        );

        if (!newSlot || !newSlot.isAvailable || newSlot.isBooked) {
            return res.status(400).json({ message: 'Selected time slot is not available' });
        }

        // Update appointment
        appointment.appointmentDate = new Date(appointmentDate);
        appointment.timeSlot = timeSlot;
        appointment.rescheduleHistory.push({
            previousDate,
            previousTimeSlot,
            reason,
            rescheduledAt: new Date(),
            rescheduledBy: req.user.id
        });

        // Recalculate AI score
        const doctorWorkload = await AIOptimizer.calculateDoctorWorkload(
            appointment.doctor,
            new Date(appointmentDate)
        );
        const waitingTime = moment().diff(appointment.createdAt, 'minutes');
        appointment.aiScore = AIOptimizer.calculatePriorityScore(
            appointment,
            doctorWorkload,
            waitingTime
        );

        await appointment.save();

        // Book new slot
        newSlot.isBooked = true;
        newSlot.appointment = appointment._id;
        newSlot.currentPatients += 1;
        await newSchedule.save();

        // Update queue
        await this.updateQueue(appointment.doctor, appointmentDate, appointment._id);

        // Emit real-time update
        req.io.to(`queue-${appointment.doctor}`).emit('appointment-rescheduled', {
            appointment: appointment._id,
            oldDate: previousDate,
            newDate: appointmentDate,
            newTimeSlot: timeSlot
        });

        const updatedAppointment = await Appointment.findById(appointment._id)
            .populate('doctor', 'name specialization')
            .populate('department', 'name')
            .populate('patient', 'name phone');

        res.json({
            success: true,
            appointment: updatedAppointment,
            message: 'Appointment rescheduled successfully'
        });
    } catch (error) {
        console.error('Reschedule error:', error);
        res.status(500).json({ message: 'Error rescheduling appointment' });
    }
});

// @route   PUT /api/appointments/:id/cancel
// @desc    Cancel appointment
// @access  Private
router.put('/:id/cancel', auth, async (req, res) => {
    try {
        const { reason } = req.body;

        const appointment = await Appointment.findById(req.params.id);

        if (!appointment) {
            return res.status(404).json({ message: 'Appointment not found' });
        }

        // Check authorization
        if (req.user.role === 'patient' && appointment.patient.toString() !== req.user.id) {
            return res.status(403).json({ message: 'Not authorized' });
        }

        if (req.user.role === 'doctor' && appointment.doctor.toString() !== req.user.id) {
            return res.status(403).json({ message: 'Not authorized' });
        }

        // Update appointment status
        appointment.status = 'cancelled';
        appointment.notes.admin = reason || 'Cancelled by user';
        await appointment.save();

        // Free up the slot
        const schedule = await DoctorSchedule.findOne({
            doctor: appointment.doctor,
            date: appointment.appointmentDate
        });

        if (schedule) {
            const slot = schedule.timeSlots.find(s =>
                s.start === appointment.timeSlot.start && s.end === appointment.timeSlot.end
            );
            if (slot) {
                slot.isBooked = false;
                slot.appointment = null;
                slot.currentPatients = Math.max(0, slot.currentPatients - 1);
                await schedule.save();
            }
        }

        // Remove from queue
        await this.removeFromQueue(appointment.doctor, appointment.appointmentDate, appointment._id);

        // Emit real-time update
        req.io.to(`queue-${appointment.doctor}`).emit('appointment-cancelled', {
            appointment: appointment._id,
            timeSlot: appointment.timeSlot
        });

        res.json({
            success: true,
            message: 'Appointment cancelled successfully'
        });
    } catch (error) {
        console.error('Cancel appointment error:', error);
        res.status(500).json({ message: 'Error cancelling appointment' });
    }
});

// @route   GET /api/appointments/queue/:doctorId
// @desc    Get real-time queue for doctor
// @access  Private
router.get('/queue/:doctorId', auth, async (req, res) => {
    try {
        const { doctorId } = req.params;
        const { date } = req.query;

        const queueDate = date ? new Date(date) : new Date();

        const queue = await Queue.findOne({
            doctor: doctorId,
            date: queueDate
        }).populate({
            path: 'appointments.appointment',
            populate: {
                path: 'patient',
                select: 'name phone'
            }
        });

        if (!queue) {
            return res.json({
                success: true,
                queue: {
                    appointments: [],
                    currentPosition: 1,
                    totalWaitingPatients: 0
                }
            });
        }

        // Calculate estimated wait times
        const updatedAppointments = queue.appointments.map((item, index) => {
            const estimatedWaitTime = index * queue.averageConsultationTime;
            return {
                ...item.toObject(),
                estimatedWaitTime
            };
        });

        res.json({
            success: true,
            queue: {
                ...queue.toObject(),
                appointments: updatedAppointments
            }
        });
    } catch (error) {
        console.error('Get queue error:', error);
        res.status(500).json({ message: 'Error retrieving queue' });
    }
});

// Helper functions
async function addToQueue(doctorId, departmentId, appointmentDate, appointmentId) {
    let queue = await Queue.findOne({
        doctor: doctorId,
        date: appointmentDate
    });

    if (!queue) {
        queue = new Queue({
            doctor: doctorId,
            department: departmentId,
            date: appointmentDate,
            appointments: []
        });
    }

    const position = queue.appointments.length + 1;

    queue.appointments.push({
        appointment: appointmentId,
        position,
        estimatedWaitTime: (position - 1) * queue.averageConsultationTime
    });

    await queue.save();
}

async function updateQueue(doctorId, appointmentDate, appointmentId) {
    const queue = await Queue.findOne({
        doctor: doctorId,
        date: appointmentDate
    });

    if (queue) {
        const existingIndex = queue.appointments.findIndex(
            item => item.appointment.toString() === appointmentId.toString()
        );

        if (existingIndex === -1) {
            // Add to queue if not exists
            const position = queue.appointments.length + 1;
            queue.appointments.push({
                appointment: appointmentId,
                position,
                estimatedWaitTime: (position - 1) * queue.averageConsultationTime
            });
        }

        await queue.save();
    }
}

async function removeFromQueue(doctorId, appointmentDate, appointmentId) {
    const queue = await Queue.findOne({
        doctor: doctorId,
        date: appointmentDate
    });

    if (queue) {
        queue.appointments = queue.appointments.filter(
            item => item.appointment.toString() !== appointmentId.toString()
        );

        // Reorder positions
        queue.appointments.forEach((item, index) => {
            item.position = index + 1;
            item.estimatedWaitTime = index * queue.averageConsultationTime;
        });

        await queue.save();
    }
}

module.exports = router;