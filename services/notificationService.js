const nodemailer = require('nodemailer');
const twilio = require('twilio');
const cron = require('node-cron');
const Appointment = require('../models/Appointment');
const User = require('../models/User');
const moment = require('moment');

class NotificationService {
    constructor() {
        // Email transporter
        this.emailTransporter = nodemailer.createTransporter({
            host: process.env.EMAIL_HOST,
            port: process.env.EMAIL_PORT,
            secure: false,
            auth: {
                user: process.env.EMAIL_USER,
                pass: process.env.EMAIL_PASS
            }
        });

        // Twilio client
        this.twilioClient = twilio(
            process.env.TWILIO_ACCOUNT_SID,
            process.env.TWILIO_AUTH_TOKEN
        );

        this.setupCronJobs();
    }

    /**
     * Send email notification
     */
    async sendEmail(to, subject, html, text) {
        try {
            const mailOptions = {
                from: process.env.EMAIL_USER,
                to,
                subject,
                html,
                text
            };

            const result = await this.emailTransporter.sendMail(mailOptions);
            console.log('Email sent successfully:', result.messageId);
            return { success: true, messageId: result.messageId };
        } catch (error) {
            console.error('Email sending error:', error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Send SMS notification
     */
    async sendSMS(to, message) {
        try {
            const result = await this.twilioClient.messages.create({
                body: message,
                from: process.env.TWILIO_PHONE_NUMBER,
                to
            });

            console.log('SMS sent successfully:', result.sid);
            return { success: true, sid: result.sid };
        } catch (error) {
            console.error('SMS sending error:', error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Send appointment confirmation
     */
    async sendAppointmentConfirmation(appointment) {
        try {
            const patient = await User.findById(appointment.patient);
            const doctor = await User.findById(appointment.doctor).populate('department');

            if (!patient || !doctor) {
                throw new Error('Patient or doctor not found');
            }

            const appointmentDate = moment(appointment.appointmentDate).format('MMMM Do YYYY');
            const appointmentTime = `${appointment.timeSlot.start} - ${appointment.timeSlot.end}`;

            // Email content
            const emailSubject = 'Appointment Confirmation - Hospital Management System';
            const emailHtml = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #2c5aa0;">Appointment Confirmed</h2>
          <p>Dear ${patient.name},</p>
          <p>Your appointment has been successfully scheduled. Here are the details:</p>
          
          <div style="background-color: #f8f9fa; padding: 20px; border-radius: 5px; margin: 20px 0;">
            <h3 style="margin-top: 0; color: #2c5aa0;">Appointment Details</h3>
            <p><strong>Doctor:</strong> Dr. ${doctor.name}</p>
            <p><strong>Specialization:</strong> ${doctor.specialization}</p>
            <p><strong>Department:</strong> ${doctor.department.name}</p>
            <p><strong>Date:</strong> ${appointmentDate}</p>
            <p><strong>Time:</strong> ${appointmentTime}</p>
            <p><strong>Token Number:</strong> ${appointment.tokenNumber}</p>
            <p><strong>Consultation Fee:</strong> $${appointment.consultationFee}</p>
          </div>
          
          <div style="background-color: #e7f3ff; padding: 15px; border-radius: 5px; margin: 20px 0;">
            <h4 style="margin-top: 0; color: #0066cc;">Important Instructions</h4>
            <ul>
              <li>Please arrive 15 minutes before your scheduled time</li>
              <li>Bring a valid ID and insurance card (if applicable)</li>
              <li>Bring any previous medical records or test results</li>
              <li>If you need to reschedule, please contact us at least 24 hours in advance</li>
            </ul>
          </div>
          
          <p>If you have any questions, please don't hesitate to contact us.</p>
          <p>Thank you for choosing our hospital.</p>
          
          <div style="margin-top: 30px; padding-top: 20px; border-top: 1px solid #ddd; color: #666;">
            <p><small>This is an automated message. Please do not reply to this email.</small></p>
          </div>
        </div>
      `;

            // SMS content
            const smsMessage = `Appointment confirmed! Dr. ${doctor.name} on ${appointmentDate} at ${appointmentTime}. Token: ${appointment.tokenNumber}. Please arrive 15 mins early.`;

            // Send notifications
            const emailResult = await this.sendEmail(patient.email, emailSubject, emailHtml);
            const smsResult = await this.sendSMS(patient.phone, smsMessage);

            // Update appointment with notification status
            appointment.remindersSent.push(
                {
                    type: 'email',
                    sentAt: new Date(),
                    status: emailResult.success ? 'sent' : 'failed'
                },
                {
                    type: 'sms',
                    sentAt: new Date(),
                    status: smsResult.success ? 'sent' : 'failed'
                }
            );

            await appointment.save();

            return {
                success: true,
                email: emailResult,
                sms: smsResult
            };
        } catch (error) {
            console.error('Appointment confirmation error:', error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Send appointment reminder
     */
    async sendAppointmentReminder(appointment, reminderType = '24h') {
        try {
            const patient = await User.findById(appointment.patient);
            const doctor = await User.findById(appointment.doctor);

            if (!patient || !doctor) {
                throw new Error('Patient or doctor not found');
            }

            const appointmentDate = moment(appointment.appointmentDate).format('MMMM Do YYYY');
            const appointmentTime = `${appointment.timeSlot.start} - ${appointment.timeSlot.end}`;

            let reminderText = '';
            let emailSubject = '';

            switch (reminderType) {
                case '24h':
                    reminderText = 'tomorrow';
                    emailSubject = 'Appointment Reminder - Tomorrow';
                    break;
                case '2h':
                    reminderText = 'in 2 hours';
                    emailSubject = 'Appointment Reminder - In 2 Hours';
                    break;
                case '30m':
                    reminderText = 'in 30 minutes';
                    emailSubject = 'Appointment Reminder - In 30 Minutes';
                    break;
                default:
                    reminderText = 'soon';
                    emailSubject = 'Appointment Reminder';
            }

            // Email content
            const emailHtml = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #2c5aa0;">Appointment Reminder</h2>
          <p>Dear ${patient.name},</p>
          <p>This is a friendly reminder that you have an appointment <strong>${reminderText}</strong>.</p>
          
          <div style="background-color: #f8f9fa; padding: 20px; border-radius: 5px; margin: 20px 0;">
            <h3 style="margin-top: 0; color: #2c5aa0;">Appointment Details</h3>
            <p><strong>Doctor:</strong> Dr. ${doctor.name}</p>
            <p><strong>Date:</strong> ${appointmentDate}</p>
            <p><strong>Time:</strong> ${appointmentTime}</p>
            <p><strong>Token Number:</strong> ${appointment.tokenNumber}</p>
          </div>
          
          <p>Please arrive 15 minutes before your scheduled time.</p>
          <p>If you need to reschedule or cancel, please contact us as soon as possible.</p>
        </div>
      `;

            // SMS content
            const smsMessage = `Reminder: Appointment with Dr. ${doctor.name} ${reminderText} at ${appointmentTime}. Token: ${appointment.tokenNumber}`;

            // Send notifications
            const emailResult = await this.sendEmail(patient.email, emailSubject, emailHtml);
            const smsResult = await this.sendSMS(patient.phone, smsMessage);

            // Update appointment
            appointment.remindersSent.push(
                {
                    type: 'email',
                    sentAt: new Date(),
                    status: emailResult.success ? 'sent' : 'failed'
                },
                {
                    type: 'sms',
                    sentAt: new Date(),
                    status: smsResult.success ? 'sent' : 'failed'
                }
            );

            await appointment.save();

            return {
                success: true,
                email: emailResult,
                sms: smsResult
            };
        } catch (error) {
            console.error('Appointment reminder error:', error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Send cancellation notification
     */
    async sendCancellationNotification(appointment, reason) {
        try {
            const patient = await User.findById(appointment.patient);
            const doctor = await User.findById(appointment.doctor);

            if (!patient || !doctor) {
                throw new Error('Patient or doctor not found');
            }

            const appointmentDate = moment(appointment.appointmentDate).format('MMMM Do YYYY');
            const appointmentTime = `${appointment.timeSlot.start} - ${appointment.timeSlot.end}`;

            // Email content
            const emailSubject = 'Appointment Cancelled - Hospital Management System';
            const emailHtml = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #dc3545;">Appointment Cancelled</h2>
          <p>Dear ${patient.name},</p>
          <p>We regret to inform you that your appointment has been cancelled.</p>
          
          <div style="background-color: #f8f9fa; padding: 20px; border-radius: 5px; margin: 20px 0;">
            <h3 style="margin-top: 0; color: #dc3545;">Cancelled Appointment Details</h3>
            <p><strong>Doctor:</strong> Dr. ${doctor.name}</p>
            <p><strong>Date:</strong> ${appointmentDate}</p>
            <p><strong>Time:</strong> ${appointmentTime}</p>
            <p><strong>Token Number:</strong> ${appointment.tokenNumber}</p>
            ${reason ? `<p><strong>Reason:</strong> ${reason}</p>` : ''}
          </div>
          
          <p>We apologize for any inconvenience caused. Please contact us to reschedule your appointment.</p>
          <p>If payment was made, a refund will be processed within 3-5 business days.</p>
        </div>
      `;

            // SMS content
            const smsMessage = `Appointment cancelled: Dr. ${doctor.name} on ${appointmentDate} at ${appointmentTime}. Please contact us to reschedule.`;

            // Send notifications
            const emailResult = await this.sendEmail(patient.email, emailSubject, emailHtml);
            const smsResult = await this.sendSMS(patient.phone, smsMessage);

            return {
                success: true,
                email: emailResult,
                sms: smsResult
            };
        } catch (error) {
            console.error('Cancellation notification error:', error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Setup cron jobs for automated reminders
     */
    setupCronJobs() {
        // Send 24-hour reminders (runs every hour)
        cron.schedule('0 * * * *', async () => {
            console.log('Running 24-hour reminder job...');
            await this.send24HourReminders();
        });

        // Send 2-hour reminders (runs every 30 minutes)
        cron.schedule('*/30 * * * *', async () => {
            console.log('Running 2-hour reminder job...');
            await this.send2HourReminders();
        });

        // Send 30-minute reminders (runs every 15 minutes)
        cron.schedule('*/15 * * * *', async () => {
            console.log('Running 30-minute reminder job...');
            await this.send30MinuteReminders();
        });
    }

    /**
     * Send 24-hour reminders
     */
    async send24HourReminders() {
        try {
            const tomorrow = moment().add(1, 'day');
            const startOfTomorrow = tomorrow.startOf('day').toDate();
            const endOfTomorrow = tomorrow.endOf('day').toDate();

            const appointments = await Appointment.find({
                appointmentDate: { $gte: startOfTomorrow, $lte: endOfTomorrow },
                status: { $in: ['scheduled', 'confirmed'] },
                'remindersSent.type': { $ne: '24h-reminder' }
            });

            for (const appointment of appointments) {
                await this.sendAppointmentReminder(appointment, '24h');

                // Mark as 24h reminder sent
                appointment.remindersSent.push({
                    type: '24h-reminder',
                    sentAt: new Date(),
                    status: 'sent'
                });
                await appointment.save();
            }

            console.log(`Sent 24-hour reminders for ${appointments.length} appointments`);
        } catch (error) {
            console.error('24-hour reminder job error:', error);
        }
    }

    /**
     * Send 2-hour reminders
     */
    async send2HourReminders() {
        try {
            const twoHoursLater = moment().add(2, 'hours');
            const startTime = twoHoursLater.subtract(15, 'minutes').toDate();
            const endTime = twoHoursLater.add(30, 'minutes').toDate();

            const appointments = await Appointment.find({
                appointmentDate: { $gte: startTime, $lte: endTime },
                status: { $in: ['scheduled', 'confirmed'] },
                'remindersSent.type': { $ne: '2h-reminder' }
            });

            for (const appointment of appointments) {
                await this.sendAppointmentReminder(appointment, '2h');

                // Mark as 2h reminder sent
                appointment.remindersSent.push({
                    type: '2h-reminder',
                    sentAt: new Date(),
                    status: 'sent'
                });
                await appointment.save();
            }

            console.log(`Sent 2-hour reminders for ${appointments.length} appointments`);
        } catch (error) {
            console.error('2-hour reminder job error:', error);
        }
    }

    /**
     * Send 30-minute reminders
     */
    async send30MinuteReminders() {
        try {
            const thirtyMinutesLater = moment().add(30, 'minutes');
            const startTime = thirtyMinutesLater.subtract(7, 'minutes').toDate();
            const endTime = thirtyMinutesLater.add(15, 'minutes').toDate();

            const appointments = await Appointment.find({
                appointmentDate: { $gte: startTime, $lte: endTime },
                status: { $in: ['scheduled', 'confirmed'] },
                'remindersSent.type': { $ne: '30m-reminder' }
            });

            for (const appointment of appointments) {
                await this.sendAppointmentReminder(appointment, '30m');

                // Mark as 30m reminder sent
                appointment.remindersSent.push({
                    type: '30m-reminder',
                    sentAt: new Date(),
                    status: 'sent'
                });
                await appointment.save();
            }

            console.log(`Sent 30-minute reminders for ${appointments.length} appointments`);
        } catch (error) {
            console.error('30-minute reminder job error:', error);
        }
    }
}

module.exports = new NotificationService();