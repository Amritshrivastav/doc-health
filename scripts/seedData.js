const mongoose = require('mongoose');
const User = require('../models/User');
const Department = require('../models/Department');
const bcrypt = require('bcryptjs');
require('dotenv').config();

// Connect to MongoDB
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/hospital_optimizer', {
    useNewUrlParser: true,
    useUnifiedTopology: true,
});

async function seedData() {
    try {
        console.log('Starting data seeding...');

        // Clear existing data
        await User.deleteMany({});
        await Department.deleteMany({});

        // Create departments
        const departments = [
            {
                name: 'General Medicine',
                description: 'General medical services and primary care',
                location: { floor: 1, wing: 'A', roomNumbers: ['101', '102', '103'] },
                operatingHours: {
                    monday: { start: '09:00', end: '17:00', isOpen: true },
                    tuesday: { start: '09:00', end: '17:00', isOpen: true },
                    wednesday: { start: '09:00', end: '17:00', isOpen: true },
                    thursday: { start: '09:00', end: '17:00', isOpen: true },
                    friday: { start: '09:00', end: '17:00', isOpen: true },
                    saturday: { start: '09:00', end: '13:00', isOpen: true },
                    sunday: { start: '09:00', end: '13:00', isOpen: false }
                }
            },
            {
                name: 'Cardiology',
                description: 'Heart and cardiovascular system care',
                location: { floor: 2, wing: 'B', roomNumbers: ['201', '202'] },
                operatingHours: {
                    monday: { start: '08:00', end: '18:00', isOpen: true },
                    tuesday: { start: '08:00', end: '18:00', isOpen: true },
                    wednesday: { start: '08:00', end: '18:00', isOpen: true },
                    thursday: { start: '08:00', end: '18:00', isOpen: true },
                    friday: { start: '08:00', end: '18:00', isOpen: true },
                    saturday: { start: '09:00', end: '14:00', isOpen: true },
                    sunday: { start: '09:00', end: '14:00', isOpen: false }
                }
            },
            {
                name: 'Neurology',
                description: 'Brain and nervous system disorders',
                location: { floor: 3, wing: 'C', roomNumbers: ['301', '302'] },
                operatingHours: {
                    monday: { start: '09:00', end: '17:00', isOpen: true },
                    tuesday: { start: '09:00', end: '17:00', isOpen: true },
                    wednesday: { start: '09:00', end: '17:00', isOpen: true },
                    thursday: { start: '09:00', end: '17:00', isOpen: true },
                    friday: { start: '09:00', end: '17:00', isOpen: true },
                    saturday: { start: '09:00', end: '13:00', isOpen: true },
                    sunday: { start: '09:00', end: '13:00', isOpen: false }
                }
            },
            {
                name: 'Orthopedics',
                description: 'Bone, joint, and muscle care',
                location: { floor: 2, wing: 'A', roomNumbers: ['203', '204'] },
                operatingHours: {
                    monday: { start: '08:00', end: '16:00', isOpen: true },
                    tuesday: { start: '08:00', end: '16:00', isOpen: true },
                    wednesday: { start: '08:00', end: '16:00', isOpen: true },
                    thursday: { start: '08:00', end: '16:00', isOpen: true },
                    friday: { start: '08:00', end: '16:00', isOpen: true },
                    saturday: { start: '09:00', end: '12:00', isOpen: true },
                    sunday: { start: '09:00', end: '12:00', isOpen: false }
                }
            },
            {
                name: 'Pediatrics',
                description: 'Children and adolescent healthcare',
                location: { floor: 1, wing: 'B', roomNumbers: ['104', '105', '106'] },
                operatingHours: {
                    monday: { start: '09:00', end: '17:00', isOpen: true },
                    tuesday: { start: '09:00', end: '17:00', isOpen: true },
                    wednesday: { start: '09:00', end: '17:00', isOpen: true },
                    thursday: { start: '09:00', end: '17:00', isOpen: true },
                    friday: { start: '09:00', end: '17:00', isOpen: true },
                    saturday: { start: '09:00', end: '13:00', isOpen: true },
                    sunday: { start: '09:00', end: '13:00', isOpen: false }
                }
            }
        ];

        const createdDepartments = await Department.insertMany(departments);
        console.log(`Created ${createdDepartments.length} departments`);

        // Create admin user
        const adminPassword = await bcrypt.hash('admin123', 10);
        const admin = new User({
            name: 'System Administrator',
            email: 'admin@hospital.com',
            password: adminPassword,
            role: 'admin',
            phone: '+1234567890',
            isActive: true
        });
        await admin.save();
        console.log('Created admin user');

        // Create sample doctors
        const doctors = [
            {
                name: 'Dr. Sarah Johnson',
                email: 'sarah.johnson@hospital.com',
                password: await bcrypt.hash('doctor123', 10),
                role: 'doctor',
                phone: '+1234567891',
                specialization: 'Cardiology',
                department: createdDepartments.find(d => d.name === 'Cardiology')._id,
                licenseNumber: 'MD12345',
                experience: 15,
                consultationFee: 150,
                rating: 4.8,
                totalRatings: 120
            },
            {
                name: 'Dr. Michael Chen',
                email: 'michael.chen@hospital.com',
                password: await bcrypt.hash('doctor123', 10),
                role: 'doctor',
                phone: '+1234567892',
                specialization: 'Neurology',
                department: createdDepartments.find(d => d.name === 'Neurology')._id,
                licenseNumber: 'MD12346',
                experience: 12,
                consultationFee: 180,
                rating: 4.9,
                totalRatings: 95
            },
            {
                name: 'Dr. Emily Rodriguez',
                email: 'emily.rodriguez@hospital.com',
                password: await bcrypt.hash('doctor123', 10),
                role: 'doctor',
                phone: '+1234567893',
                specialization: 'Pediatrics',
                department: createdDepartments.find(d => d.name === 'Pediatrics')._id,
                licenseNumber: 'MD12347',
                experience: 8,
                consultationFee: 120,
                rating: 4.7,
                totalRatings: 85
            },
            {
                name: 'Dr. James Wilson',
                email: 'james.wilson@hospital.com',
                password: await bcrypt.hash('doctor123', 10),
                role: 'doctor',
                phone: '+1234567894',
                specialization: 'Orthopedics',
                department: createdDepartments.find(d => d.name === 'Orthopedics')._id,
                licenseNumber: 'MD12348',
                experience: 20,
                consultationFee: 200,
                rating: 4.6,
                totalRatings: 150
            },
            {
                name: 'Dr. Lisa Thompson',
                email: 'lisa.thompson@hospital.com',
                password: await bcrypt.hash('doctor123', 10),
                role: 'doctor',
                phone: '+1234567895',
                specialization: 'General Medicine',
                department: createdDepartments.find(d => d.name === 'General Medicine')._id,
                licenseNumber: 'MD12349',
                experience: 10,
                consultationFee: 100,
                rating: 4.5,
                totalRatings: 200
            }
        ];

        const createdDoctors = await User.insertMany(doctors);
        console.log(`Created ${createdDoctors.length} doctors`);

        // Create sample patients
        const patients = [
            {
                name: 'John Smith',
                email: 'john.smith@email.com',
                password: await bcrypt.hash('patient123', 10),
                role: 'patient',
                phone: '+1234567896',
                dateOfBirth: new Date('1985-06-15'),
                gender: 'male',
                address: '123 Main St, City, State 12345',
                emergencyContact: {
                    name: 'Jane Smith',
                    phone: '+1234567897',
                    relationship: 'Spouse'
                }
            },
            {
                name: 'Maria Garcia',
                email: 'maria.garcia@email.com',
                password: await bcrypt.hash('patient123', 10),
                role: 'patient',
                phone: '+1234567898',
                dateOfBirth: new Date('1990-03-22'),
                gender: 'female',
                address: '456 Oak Ave, City, State 12345',
                emergencyContact: {
                    name: 'Carlos Garcia',
                    phone: '+1234567899',
                    relationship: 'Husband'
                }
            },
            {
                name: 'Robert Johnson',
                email: 'robert.johnson@email.com',
                password: await bcrypt.hash('patient123', 10),
                role: 'patient',
                phone: '+1234567800',
                dateOfBirth: new Date('1978-11-08'),
                gender: 'male',
                address: '789 Pine St, City, State 12345',
                emergencyContact: {
                    name: 'Susan Johnson',
                    phone: '+1234567801',
                    relationship: 'Wife'
                }
            }
        ];

        const createdPatients = await User.insertMany(patients);
        console.log(`Created ${createdPatients.length} patients`);

        console.log('\n=== SEEDING COMPLETED ===');
        console.log('\nLogin Credentials:');
        console.log('Admin: admin@hospital.com / admin123');
        console.log('Doctor: sarah.johnson@hospital.com / doctor123');
        console.log('Patient: john.smith@email.com / patient123');
        console.log('\nAll doctors use password: doctor123');
        console.log('All patients use password: patient123');

    } catch (error) {
        console.error('Error seeding data:', error);
    } finally {
        mongoose.connection.close();
    }
}

// Run the seeding
seedData();