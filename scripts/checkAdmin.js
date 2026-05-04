const mongoose = require('mongoose');
const User = require('../models/User');
const bcrypt = require('bcryptjs');
require('dotenv').config();

async function checkAdmin() {
    try {
        await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/hospital_optimizer', {
            useNewUrlParser: true,
            useUnifiedTopology: true,
        });

        console.log('🔍 Checking admin user...');

        const admin = await User.findOne({ email: 'admin@hospital.com' });

        if (admin) {
            console.log('✅ Admin user found:');
            console.log('- Email:', admin.email);
            console.log('- Role:', admin.role);
            console.log('- Name:', admin.name);
            console.log('- Active:', admin.isActive);

            // Test password
            const testPassword = 'admin123';
            const isPasswordValid = await bcrypt.compare(testPassword, admin.password);
            console.log('- Password test:', isPasswordValid ? '✅ Valid' : '❌ Invalid');

        } else {
            console.log('❌ Admin user not found. Creating new admin...');

            const newAdmin = new User({
                name: 'System Administrator',
                email: 'admin@hospital.com',
                password: 'admin123', // Will be hashed by the pre-save hook
                role: 'admin',
                phone: '+1234567890',
                isActive: true
            });

            await newAdmin.save();
            console.log('✅ New admin user created successfully!');
        }

        mongoose.connection.close();

    } catch (error) {
        console.error('❌ Error:', error);
        mongoose.connection.close();
    }
}

checkAdmin();