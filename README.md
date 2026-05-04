# Hospital Appointment Optimizer - AI-Powered Healthcare Management System

A comprehensive hospital appointment scheduling and optimization system powered by artificial intelligence, featuring real-time queue management, smart notifications, and advanced analytics.

## 🚀 Key Features

### 1. **AI-Powered Scheduling**
- **Smart Slot Recommendations**: AI analyzes doctor workload, patient urgency, and historical patterns
- **Priority-Based Scoring**: `score = urgency + waiting_time + doctor_load_factor`
- **Optimization Algorithms**: Greedy algorithms with upgrade path to linear programming and reinforcement learning

### 2. **Multi-Role System**
- **Admin**: Manage doctors, departments, schedules, and system analytics
- **Doctor**: Set availability, view appointments, manage schedules
- **Patient**: Book/reschedule/cancel appointments with AI recommendations

### 3. **Real-Time Queue Management**
- Live queue tracking with WebSocket integration
- Estimated waiting times and token system
- Real-time notifications for all stakeholders

### 4. **Doctor Availability Engine**
- Comprehensive schedule management
- Leave handling and emergency overrides
- Overbooking rules and workload optimization

### 5. **Smart Notification System**
- Automated SMS and email reminders (24h, 2h, 30min before)
- Appointment confirmations and cancellation alerts
- Multi-channel notification support

### 6. **Advanced Analytics & Reporting**
- Performance metrics and optimization insights
- AI impact analysis and completion rates
- Department-wise analytics and trends

## 🛠 Technology Stack

### Backend
- **Node.js** with Express.js framework
- **MongoDB** with Mongoose ODM
- **Socket.IO** for real-time communication
- **JWT** for authentication
- **Nodemailer** for email notifications
- **Twilio** for SMS notifications
- **Node-cron** for scheduled tasks

### Frontend
- **Vanilla JavaScript** with modern ES6+ features
- **CSS Grid & Flexbox** for responsive design
- **Socket.IO Client** for real-time updates
- **Font Awesome** icons and Google Fonts

### AI & Optimization
- Custom AI algorithms for appointment optimization
- Priority scoring system with multiple factors
- Pattern recognition for historical data analysis
- Scalable architecture for ML model integration

## 📋 Prerequisites

- Node.js (v14 or higher)
- MongoDB (v4.4 or higher)
- npm or yarn package manager

## 🔧 Installation & Setup

### 1. Clone the Repository
```bash
git clone <repository-url>
cd hospital-appointment-optimizer
```

### 2. Install Dependencies
```bash
npm install
```

### 3. Environment Configuration
Create a `.env` file in the root directory:
```env
NODE_ENV=development
PORT=5000
MONGODB_URI=mongodb://localhost:27017/hospital_optimizer
JWT_SECRET=your_jwt_secret_key_here
CLIENT_URL=http://localhost:3000

# Email Configuration (Gmail example)
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USER=your_email@gmail.com
EMAIL_PASS=your_app_password

# SMS Configuration (Twilio)
TWILIO_ACCOUNT_SID=your_twilio_account_sid
TWILIO_AUTH_TOKEN=your_twilio_auth_token
TWILIO_PHONE_NUMBER=+1234567890

# AI/ML Configuration (Optional)
AI_MODEL_ENDPOINT=http://localhost:8000/predict
AI_API_KEY=your_ai_api_key
```

### 4. Database Setup
Ensure MongoDB is running on your system:
```bash
# Start MongoDB service
mongod

# Or using MongoDB service
sudo systemctl start mongod
```

### 5. Start the Application
```bash
# Development mode with auto-restart
npm run dev

# Production mode
npm start
```

The application will be available at `http://localhost:5000`

## 🏥 System Architecture

### Database Models
- **User**: Patients, doctors, and administrators with role-based fields
- **Appointment**: Comprehensive appointment data with AI scoring
- **DoctorSchedule**: Availability management with workload tracking
- **Department**: Hospital department organization
- **Queue**: Real-time queue management with position tracking

### AI Optimization Engine
```javascript
// Priority Calculation Algorithm
const priorityScore = calculatePriorityScore({
  urgency: emergencyLevel,     // 0-100 points
  waitingTime: minutesWaited,  // +2 points per minute
  doctorLoad: workloadPercent, // -workload% points
  appointmentType: typeScore,  // Emergency > Follow-up > Routine
  patientHistory: historyScore // Based on past patterns
});
```

### API Endpoints

#### Authentication
- `POST /api/auth/register` - User registration
- `POST /api/auth/login` - User login
- `GET /api/auth/me` - Get current user
- `PUT /api/auth/profile` - Update profile

#### Appointments
- `GET /api/appointments/ai-recommendations` - AI-powered slot recommendations
- `POST /api/appointments` - Book new appointment
- `GET /api/appointments/my-appointments` - User's appointments
- `PUT /api/appointments/:id/reschedule` - Reschedule appointment
- `GET /api/appointments/queue/:doctorId` - Real-time queue status

#### Doctors
- `GET /api/doctors` - List doctors with filters
- `GET /api/doctors/:id/availability` - Doctor availability
- `POST /api/doctors/schedule` - Set doctor schedule
- `GET /api/doctors/analytics/workload` - Workload analytics

#### AI Optimization
- `POST /api/ai/optimize-schedule` - Optimize doctor's schedule
- `POST /api/ai/advanced-optimization` - Advanced optimization algorithms
- `POST /api/ai/predict-no-show` - Predict appointment no-show probability
- `GET /api/ai/analytics/optimization-impact` - AI impact analytics

#### Admin
- `GET /api/admin/dashboard` - Admin dashboard statistics
- `GET /api/admin/users` - User management
- `GET /api/admin/reports/analytics` - Comprehensive analytics
- `POST /api/admin/bulk-actions/notify-patients` - Bulk notifications

## 🤖 AI Features in Detail

### 1. Smart Appointment Scheduling
The system goes beyond basic "select date → select time" by implementing:

```javascript
// AI Recommendation Algorithm
const recommendations = await AIOptimizer.recommendTimeSlots(
  patientId,
  doctorId,
  preferredDate,
  appointmentType
);

// Factors considered:
// - Doctor workload and availability patterns
// - Patient urgency and medical history
// - Historical appointment success rates
// - Time-of-day preferences and outcomes
// - Department efficiency metrics
```

### 2. Priority-Based Queue Optimization
```javascript
// Dynamic Priority Scoring
const priorityScore = 
  urgencyScore +           // Emergency = 100, High = 75, Medium = 50, Low = 25
  waitingTimeScore +       // +2 points per minute waited
  doctorLoadFactor +       // Inverse of doctor's current workload
  appointmentTypeScore +   // Emergency > Follow-up > Consultation > Routine
  patientHistoryScore;     // Based on past appointment patterns
```

### 3. Predictive Analytics
- **No-Show Prediction**: ML algorithms predict appointment no-show probability
- **Workload Forecasting**: Predict doctor workload for optimal scheduling
- **Patient Flow Optimization**: Analyze and optimize patient flow patterns

## 📱 User Interfaces

### Patient Dashboard
- AI-recommended appointment slots
- Real-time queue position and wait times
- Appointment history and medical records
- Notification preferences and reminders

### Doctor Dashboard
- Schedule management with AI optimization
- Real-time patient queue with priorities
- Workload analytics and performance metrics
- Emergency override capabilities

### Admin Dashboard
- System-wide analytics and reporting
- User and department management
- AI optimization impact analysis
- Bulk operations and notifications

## 🔔 Notification System

### Automated Reminders
- **24-hour reminder**: Sent day before appointment
- **2-hour reminder**: Sent 2 hours before appointment
- **30-minute reminder**: Final reminder before appointment

### Real-Time Notifications
- Appointment confirmations and changes
- Queue position updates
- Emergency schedule changes
- System alerts and maintenance notices

## 📊 Analytics & Reporting

### Key Metrics Tracked
- **Appointment Completion Rate**: Percentage of completed vs. scheduled appointments
- **Average Wait Time**: Real-time and historical wait time analysis
- **Doctor Utilization**: Workload distribution and efficiency metrics
- **Patient Satisfaction**: Rating-based satisfaction tracking
- **AI Optimization Impact**: Before/after optimization comparisons

### Reports Available
- Daily/Weekly/Monthly appointment summaries
- Department-wise performance analysis
- Doctor productivity and patient satisfaction reports
- AI optimization effectiveness reports
- Financial analytics and revenue tracking

## 🚀 Deployment

### Production Deployment
1. Set `NODE_ENV=production` in environment variables
2. Configure production database connection
3. Set up SSL certificates for HTTPS
4. Configure production email and SMS services
5. Set up monitoring and logging

### Docker Deployment (Optional)
```dockerfile
# Dockerfile example
FROM node:16-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
EXPOSE 5000
CMD ["npm", "start"]
```

## 🔒 Security Features

- JWT-based authentication with secure token management
- Role-based access control (RBAC)
- Input validation and sanitization
- Rate limiting to prevent abuse
- Secure password hashing with bcrypt
- CORS configuration for cross-origin requests

## 🧪 Testing

```bash
# Run tests
npm test

# Run tests with coverage
npm run test:coverage
```

## 📈 Performance Optimization

- Database indexing for efficient queries
- Connection pooling for database operations
- Caching strategies for frequently accessed data
- Optimized API responses with pagination
- Real-time updates with minimal overhead

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🆘 Support

For support and questions:
- Create an issue in the GitHub repository
- Email: support@medioptimize.com
- Documentation: [Wiki](https://github.com/your-repo/wiki)

## 🔮 Future Enhancements

### Planned Features
- **Machine Learning Integration**: Advanced ML models for prediction and optimization
- **Mobile Applications**: Native iOS and Android apps
- **Telemedicine Integration**: Video consultation capabilities
- **IoT Integration**: Smart hospital device integration
- **Blockchain**: Secure medical record management
- **Multi-language Support**: Internationalization and localization

### AI Roadmap
- **Reinforcement Learning**: Advanced scheduling optimization
- **Natural Language Processing**: Symptom analysis and categorization
- **Computer Vision**: Medical image analysis integration
- **Predictive Modeling**: Advanced health outcome predictions

---

**Built with ❤️ for better healthcare management**