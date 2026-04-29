require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const path = require('path');
const axios = require('axios');

const app = express();

// CORS - handles OPTIONS automatically
const corsOptions = {
    origin: [
        'https://cschoolexam-dqfc.vercel.app',
        'http://192.168.10.3:3000',
        'http://localhost:5500',
        'http://localhost:3000',
        'http://10.109.136.57:3000',
        'http://localhost:5173',
        'https://datforteschools.com.ng',
        'https://www.datforteschools.com.ng', 
        'https://datforte-git-main-zantechs-projects.vercel.app',
        'https://datforte-qhe3tl9hi-zantechs-projects.vercel.app',
        'https://www.datforte-qhe3tl9hi-zantechs-projects.vercel.app',
        'https://datforte.vercel.app',
        'https://www.datforte.vercel.app'
    ],
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-auth-token'],
    credentials: true,
    optionsSuccessStatus: 200
};

app.use(cors(corsOptions));

// ==========================================
// ✅ FIX: ADD BODY PARSER HERE!
// ==========================================
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
// ==========================================

// ==========================================
// 🛑 ADD THIS BLOCK TO STOP CORB
// ==========================================
app.use(['/student', '/public'], (req, res, next) => {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
});

// ✅ Serve frontend build
app.use(express.static(path.join(__dirname, 'frontend', 'build')));

// Health check
app.get('/', (req, res) =>
    res.json({ status: "SchoolCBT Backend is running successfully ✅" })
);

// ================= DATABASE =================
mongoose.connect(process.env.MONGODB_URI, {})
.then(() => {
    console.log('Connected to MongoDB');
})
.catch(err => {
    console.error('MongoDB connection error:', err);
    process.exit(1);
});


// 5. Define Schemas and Models

const adminSchema = new mongoose.Schema({
    username: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    name: { type: String, required: true }
});

const teacherSchema = new mongoose.Schema({
    firstName: { type: String, required: true },
    lastName: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    username: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    phone: String,
    address: String,
    qualification: String,
    experience: { type: Number, default: 0 },
    subjects: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Subject' }],
    // ── Last Login Tracking ──
    lastLogin: { type: Date, default: null },
    lastLoginIP: { type: String, default: '' },
    lastLoginDevice: { type: String, default: '' }
});

// ===================================================================
// *** CLASS TEACHER COMMENT SCHEMA ***
// ===================================================================
const classTeacherCommentSchema = new mongoose.Schema({
    student_id: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'Student', 
        required: true 
    },
    class_id: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'Class', 
        required: true 
    },
    teacher_id: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'Teacher', 
        required: true 
    },
    comment: { 
        type: String, 
        required: true,
        trim: true 
    },
    term: { 
        type: String, 
        required: true,
        trim: true
    },
    session: { 
        type: String, 
        required: true,
        trim: true
    },
    isActive: { 
        type: Boolean, 
        default: true 
    }
}, { 
    timestamps: true  // This adds createdAt and updatedAt automatically
});

// Prevent duplicate comments for same student/class/term/session
classTeacherCommentSchema.index({ 
    student_id: 1, 
    class_id: 1, 
    term: 1, 
    session: 1 
}, { unique: true });

classTeacherCommentSchema.index({ class_id: 1, term: 1, session: 1 });
// ===================================================================
// *** END OF CLASS TEACHER COMMENT SCHEMA ***
// ===================================================================

const subjectSchema = new mongoose.Schema({
    name: { type: String, required: true },
    code: { type: String, required: true, unique: true },
    classLevel: String,
    description: String
});

const classSchema = new mongoose.Schema({
    name: {
        type: String,
        required: [true, 'Class name is required'],
        trim: true,
        maxlength: [100, 'Class name cannot exceed 100 characters']
    },
    level: {
        type: String,
        required: [true, 'Class level is required'],
        trim: true
    },
    section: {
        type: String,
        required: [true, 'Class section is required'],
        trim: true,
        maxlength: [10, 'Section cannot exceed 10 characters']
    },
    session: {
        type: String,
        required: [true, 'Session is required'],
        trim: true
    },
    teacherId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Teacher',
        required: [true, 'Teacher is required']
    },
    capacity: {
        type: Number,
        required: [true, 'Capacity is required'],
        min: [1, 'Capacity must be at least 1'],
        max: [200, 'Capacity cannot exceed 200']
    },
    subjects: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Subject' }],
    students: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Student' }],
    isActive: { type: Boolean, default: true },
    
    // ✅ NEW: Result Access Block Fields
    resultAccessBlocked: { 
        type: Boolean, 
        default: false 
    },
    resultBlockReason: { 
        type: String, 
        default: '' 
    },
    resultBlockedAt: { 
        type: Date 
    },
    resultBlockedBy: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'Admin' 
    }
}, {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
});

classSchema.index({ name: 1, level: 1, section: 1, session: 1 }, { unique: true });
classSchema.index({ teacherId: 1 });
classSchema.index({ isActive: 1 });

classSchema.virtual('studentCount', {
    ref: 'Student',
    localField: '_id',
    foreignField: 'classId',
    count: true
});

const resultAccessScheduleSchema = new mongoose.Schema({
    termId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Term',
        required: true
    },
    sessionId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Session',
        required: true
    },
    resultStartTime: {
        type: Date,
        required: true
    },
    resultDeadline: {
        type: Date,
        required: true
    },
    message: {
        type: String,
        default: 'Results are not available at this time. Please check back later.'
    },
    isActive: {
        type: Boolean,
        default: true
    }
}, {
    timestamps: true
});

resultAccessScheduleSchema.index({ termId: 1, sessionId: 1 }, { unique: true });

classSchema.pre('save', async function () {
    if (this.isNew || this.isModified('name') || this.isModified('level') || this.isModified('section') || this.isModified('session')) {
        const existingClass = await this.constructor.findOne({
            _id: { $ne: this._id },
            name: this.name,
            level: this.level,
            section: this.section,
            session: this.session
        });

        if (existingClass) {
            const error = new Error('Class with this name, level, section, and session already exists');
            throw error;
        }
    }
});

const studentSchema = new mongoose.Schema({
    firstName: { type: String, required: true },
    lastName: { type: String, required: true },
    admissionNumber: { type: String, unique: true, index: true }, 
    classId: { type: mongoose.Schema.Types.ObjectId, ref: 'Class' },
    gender: { type: String, enum: ['Male', 'Female', 'Other'] },
    owingFees: { type: Boolean, default: false },
    feesAccessGranted: { type: Boolean, default: false },
    isDeleted: { type: Boolean, default: false },
    
    // ✅ NEW: Result Access Block Fields
    resultAccessBlocked: { 
        type: Boolean, 
        default: false 
    },
    resultBlockReason: { 
        type: String, 
        default: '' 
    },
    resultBlockedAt: { 
        type: Date 
    },
    resultBlockedBy: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'Admin' 
    },
    
    testResults: [{
        testId: String,
        score: Number,
        totalQuestions: Number,
        percentage: Number,
        timeTaken: Number,
        passed: Boolean,
        date: { type: Date, default: Date.now }
    }]
});

// Auto-generate admission number before saving (Mongoose v7+ compatible)
studentSchema.pre('save', async function() {
    // Only generate if the student doesn't already have one
    if (!this.admissionNumber) {
        // 1. Get the current year dynamically
        const currentYear = new Date().getFullYear().toString();
        const prefix = `DIS/${currentYear}/`;

        // 2. Find the LAST student admitted in this specific year
        const lastStudent = await this.constructor.findOne({
            admissionNumber: { $regex: `^${prefix}` } // Looks for "DIS/2025/"
        }).sort({ admissionNumber: -1 }).limit(1);

        let nextNumber = 1;

        if (lastStudent && lastStudent.admissionNumber) {
            // 3. Extract the last 3 digits (e.g., "DIS/2025/005" -> split by "/" -> take index 2 -> "005")
            const parts = lastStudent.admissionNumber.split('/');
            const lastNumber = parseInt(parts[2], 10);
            
            // If successfully parsed, add 1
            if (!isNaN(lastNumber)) {
                nextNumber = lastNumber + 1;
            }
        }

        // 4. Pad the number with leading zeros (1 becomes "001", 15 becomes "015")
        const paddedNumber = String(nextNumber).padStart(3, '0');
        
        // 5. Combine to create the final format: DIS/2025/001
        this.admissionNumber = `${prefix}${paddedNumber}`;
    }
});
module.exports = mongoose.model('Student', studentSchema);

const questionSchema = new mongoose.Schema({
    classId: { type: mongoose.Schema.Types.ObjectId, ref: 'Class', required: true },
    subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', required: true },
    questionText: { type: String, required: true },
    options: { type: [String], required: true },
    correctAnswer: { type: Number, required: true },
    difficulty: { type: String, enum: ['easy', 'medium', 'hard'], default: 'medium' },
    explanation: { type: String },
    teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'Teacher', required: true },
    isActive: { type: Boolean, default: true }
});

const studentSubmissionSchema = new mongoose.Schema({
    classId: { type: mongoose.Schema.Types.ObjectId, ref: 'Class', required: true },
    subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', required: true },
    questionText: { type: String, required: true },
    options: { type: [String], required: true },
    correctAnswer: { type: Number, required: true },
    explanation: String,
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
    isActive: { type: Boolean, default: true }
});

const testSchema = new mongoose.Schema({
    title: { type: String, required: true },
    classId: { type: mongoose.Schema.Types.ObjectId, ref: 'Class', required: true },
    subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', required: true },
    duration: { type: Number, required: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    passMark: { type: Number, required: true },
    instructions: { type: String },
    questions: [{
        questionText: { type: String, required: true },
        options: { type: [String], required: true },
        correctAnswer: { type: Number, required: true },
        difficulty: { type: String, enum: ['easy', 'medium', 'hard'], default: 'medium' },
        explanation: { type: String }
    }],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Teacher', required: true },
    isActive: { type: Boolean, default: true },
    resultsPublished: { type: Boolean, default: false },
    publishedAt: { type: Date }
}, {
    timestamps: true
});

const questionSetSchema = new mongoose.Schema({
    title: { type: String, required: true },
    classId: { type: mongoose.Schema.Types.ObjectId, ref: 'Class', required: true },
    subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', required: true },
    teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'Teacher', required: true },
    questions: [{
        questionText: { type: String, required: true },
        difficulty: { type: String, enum: ['easy', 'medium', 'hard'], default: 'medium' },
        options: { type: [String], required: true },
        correctAnswer: { type: Number, required: true },
        explanation: { type: String }
    }],
    isActive: { type: Boolean, default: true }
}, {
    timestamps: true
});

// ===================================================================
// *** TEACHER ASSIGNMENT SCHEMA ***
// ===================================================================
const teacherAssignmentSchema = new mongoose.Schema({
    teacher_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Teacher',
        required: true
    },
    class_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Class',
        required: true
    },
    subject_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Subject',
        required: true
    },
    isActive: {
        type: Boolean,
        default: true
    }
}, {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
});

teacherAssignmentSchema.index({ teacher_id: 1, class_id: 1, subject_id: 1 }, { unique: true });
// ===================================================================
// *** END OF TEACHER ASSIGNMENT SCHEMA ***
// ===================================================================

// ===================================================================
// *** GRADING SYSTEM SCHEMAS ***
// ===================================================================

const sessionSchema = new mongoose.Schema({
    name: { 
        type: String, 
        required: true, 
        unique: true,
        trim: true,
        maxlength: [20, 'Session name cannot exceed 20 characters']
    }, // e.g., "2024/2025"
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    isActive: { type: Boolean, default: true }
}, { timestamps: true });

const termSchema = new mongoose.Schema({
    name: { 
        type: String, 
        required: true, 
        enum: ['First Term', 'Second Term', 'Third Term'],
        trim: true
    },
    session: { type: mongoose.Schema.Types.ObjectId, ref: 'Session', required: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    nextTermBegins: { type: Date },
    status: { type: String, enum: ['upcoming', 'active', 'completed'], default: 'upcoming' },
    isActive: { type: Boolean, default: true }
}, { timestamps: true });

termSchema.index({ name: 1, session: 1 }, { unique: true });

const gradingSystemSchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true }, // e.g., "Standard Grading"
    grades: [{
        grade: { type: String, required: true, trim: true }, // A, B, C, D, F
        minScore: { type: Number, required: true, min: 0, max: 100 },
        maxScore: { type: Number, required: true, min: 0, max: 100 },
        remark: { type: String, trim: true }, // Excellent, Very Good, Good, Fair, Poor
        description: { type: String, trim: true }
    }],
    isDefault: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true }
}, { timestamps: true });

const continuousAssessmentSchema = new mongoose.Schema({
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
    classId: { type: mongoose.Schema.Types.ObjectId, ref: 'Class', required: true },
    subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', required: true },
    termId: { type: mongoose.Schema.Types.ObjectId, ref: 'Term', required: true },
    sessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Session', required: true },
    teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'Teacher', required: true },
    
    // CA Components (total 40)
    testScore: { type: Number, default: 0, min: 0, max: 20 },
    noteTakingScore: { type: Number, default: 0, min: 0, max: 10 },
    assignmentScore: { type: Number, default: 0, min: 0, max: 10 },
    totalCA: { type: Number, default: 0 },
    
    // Exam Score (60 marks)
    examScore: { type: Number, default: 0, min: 0, max: 60 },
    
    // Total Score (100 marks)
    totalScore: { type: Number, default: 0 },
    
    // Grade
    grade: { type: String, default: '' },
    remark: { type: String, default: '' },
    
    // Source tracking
    sourceTestId: { type: mongoose.Schema.Types.ObjectId, ref: 'Test' },
    
   
     // Approval status
    status: { type: String, enum: ['draft', 'submitted', 'approved'], default: 'draft' },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
    approvedAt: { type: Date },
    isActive: { type: Boolean, default: true }
}, { 
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
});

continuousAssessmentSchema.index({ 
    studentId: 1, 
    classId: 1, 
    subjectId: 1, 
    termId: 1, 
    sessionId: 1 
}, { unique: true });

const principalCommentSchema = new mongoose.Schema({
    studentId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Student',
        required: true
    },
    termId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Term',
        required: true
    },
    sessionId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Session',
        required: true
    },
    classId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Class'
    },
    comment: {
        type: String,
        required: true
    },
    percentage: {
        type: Number,
        default: 0
    },
    classTeacherComment: {
        type: String
    },
    isActive: {
        type: Boolean,
        default: true
    }
}, {
    timestamps: true,
    toJSON: { virtuals: true }
});

// Index for unique student per term/session
principalCommentSchema.index(
    { studentId: 1, termId: 1, sessionId: 1 }, 
    { unique: true }
);

// ===================================================================
// *** TEACHER COMMENT SCHEMA ***
// ===================================================================
const teacherCommentSchema = new mongoose.Schema({
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
    classId: { type: mongoose.Schema.Types.ObjectId, ref: 'Class', required: true },
    subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', required: true },
    teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'Teacher', required: true },
    termId: { type: mongoose.Schema.Types.ObjectId, ref: 'Term', required: true },
    sessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Session', required: true },
    comment: { type: String, required: true, trim: true },
    effortRating: { 
        type: String, 
        enum: ['excellent', 'very_good', 'good', 'fair', 'poor', ''],
        default: ''
    },
    behaviourRating: { 
        type: String, 
        enum: ['excellent', 'very_good', 'good', 'fair', 'poor', ''],
        default: ''
    },
    status: { 
        type: String, 
        enum: ['draft', 'submitted', 'approved'], 
        default: 'draft' 
    },
    submittedAt: { type: Date },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
    approvedAt: { type: Date },
    isActive: { type: Boolean, default: true }
}, { 
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
});

// Prevent duplicate comments for same student/class/subject/term/session
teacherCommentSchema.index({ 
    studentId: 1, 
    classId: 1, 
    subjectId: 1, 
    termId: 1, 
    sessionId: 1 
}, { unique: true });

teacherCommentSchema.index({ teacherId: 1, status: 1 });
teacherCommentSchema.index({ classId: 1, subjectId: 1, termId: 1, sessionId: 1 });
// ===================================================================
// *** END OF TEACHER COMMENT SCHEMA ***
// ===================================================================

// ===================================================================
// *** SCHOOL OPEN DAYS SCHEMA ***
// ===================================================================
const schoolOpenDaysSchema = new mongoose.Schema({
    term_id: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'Term', 
        required: true 
    },
    session_id: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'Session', 
        required: true 
    },
    times_open: { 
        type: Number, 
        required: true, 
        default: 0,
        min: [0, 'Times open cannot be negative']
    }
}, { 
    timestamps: true 
});

// Prevent duplicate records for same term/session
schoolOpenDaysSchema.index({ term_id: 1, session_id: 1 }, { unique: true });
// ===================================================================
// *** END OF SCHOOL OPEN DAYS SCHEMA ***
// ===================================================================

// ===================================================================
// *** ATTENDANCE SCHEMA ***
// ===================================================================
const attendanceSchema = new mongoose.Schema({
    student_id: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'Student', 
        required: true 
    },
    class_id: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'Class', 
        required: true 
    },
    term: { 
        type: String, 
        required: true,
        trim: true,
        index: true
    },
    session: { 
        type: String, 
        required: true,
        trim: true,
        index: true
    },
    times_present: { 
        type: Number, 
        default: 0,
        min: 0
    },
     teacher_id: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'Teacher' 
    },
    isActive: { type: Boolean, default: true }
}, { 
    timestamps: true 
});

// Prevent duplicate attendance records for the same student/class/term/session
attendanceSchema.index({ 
    student_id: 1, 
    class_id: 1, 
    term: 1, 
    session: 1 
}, { unique: true });

// ===================================================================
// *** END OF ATTENDANCE SCHEMA ***
// ===================================================================

// ===================================================================
// *** END OF GRADING SYSTEM SCHEMAS ***
// ===================================================================

// Create Models
const Admin = mongoose.model('Admin', adminSchema);
const Teacher = mongoose.model('Teacher', teacherSchema);
const Subject = mongoose.model('Subject', subjectSchema);
const Class = mongoose.model('Class', classSchema);
const Student = mongoose.model('Student', studentSchema);
const Question = mongoose.model('Question', questionSchema);
const StudentSubmission = mongoose.model('StudentSubmission', studentSubmissionSchema);
const Test = mongoose.model('Test', testSchema);
const QuestionSet = mongoose.model('QuestionSet', questionSetSchema);
const TeacherAssignment = mongoose.model('TeacherAssignment', teacherAssignmentSchema);
const Session = mongoose.model('Session', sessionSchema);
const Term = mongoose.model('Term', termSchema);
const GradingSystem = mongoose.model('GradingSystem', gradingSystemSchema);
const ContinuousAssessment = mongoose.model('ContinuousAssessment', continuousAssessmentSchema);
const PrincipalComment = mongoose.model('PrincipalComment', principalCommentSchema);
const TeacherComment = mongoose.model('TeacherComment', teacherCommentSchema);
const ClassTeacherComment = mongoose.model('ClassTeacherComment', classTeacherCommentSchema);
const SchoolOpenDays = mongoose.model('SchoolOpenDays', schoolOpenDaysSchema);
const Attendance = mongoose.model('Attendance', attendanceSchema);
const ResultAccessSchedule = mongoose.model('ResultAccessSchedule', resultAccessScheduleSchema);

// ===================================================================
// *** ADMISSION NUMBER GENERATOR ***
// ===================================================================


// ===================================================================
// *** CENTRALIZED TERM/SESSION RESOLVER ***
// ===================================================================
const resolveTermAndSession = async (termId, sessionId) => {
    try {
        let term = null;
        let session = null;

        // 1. Try specified termId first
        if (termId && mongoose.Types.ObjectId.isValid(termId)) {
            term = await Term.findById(termId).populate('session', 'name');
        }

        // 2. Fall back to active term
        if (!term) {
            term = await Term.findOne({ status: 'active', isActive: true }).populate('session', 'name');
        }

        // 3. Fall back to most recent term
        if (!term) {
            term = await Term.findOne({ isActive: true }).sort({ startDate: -1 }).populate('session', 'name');
        }

        // 4. Get session
        if (sessionId && mongoose.Types.ObjectId.isValid(sessionId)) {
            session = await Session.findById(sessionId);
        }

        // 5. Fall back to term's session
        if (!session && term && term.session) {
            session = term.session;
        }

        // 6. Fall back to most recent session
        if (!session) {
            session = await Session.findOne({ isActive: true }).sort({ name: -1 });
        }

        return {
            term,
            session,
            termId: term ? term._id : null,
            sessionId: session ? session._id : null,
            termName: term ? term.name : null,
            sessionName: session ? session.name : null
        };
    } catch (error) {
        console.error('[RESOLVE TERM/SESSION] Error:', error);
        return { term: null, session: null, termId: null, sessionId: null, termName: null, sessionName: null };
    }
};

const generateAdmissionNumber = async () => {
    const currentYear = new Date().getFullYear();
    const prefix = 'DIS';
    
    const pattern = new RegExp(`^${prefix}\\/${currentYear}\\/\\d{3}$`);
    
    const lastStudent = await Student.findOne({ admissionNumber: pattern })
        .sort({ admissionNumber: -1 })
        .limit(1)
        .select('admissionNumber');
    
    let nextNumber = 1;
    
    if (lastStudent) {
        const parts = lastStudent.admissionNumber.split('/');
        const lastNumber = parseInt(parts[2], 10);
        nextNumber = lastNumber + 1;
    }
    
    const formattedNumber = nextNumber.toString().padStart(3, '0');
    
    return `${prefix}/${currentYear}/${formattedNumber}`;
};


// 6. Authentication Middleware
const authenticateToken = (req, res, next) => {
    try {
        const authHeader = req.header('Authorization');
        const token = authHeader && authHeader.split(' ')[1];

        if (!token) {
            return res.status(401).json({
                success: false,
                message: 'Access denied. No token provided.'
            });
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        if (decoded.user) {
            req.user = decoded.user;
        } else {
            req.user = decoded;
        }

        next();
    } catch (error) {
        console.error('Auth error:', error);
        res.status(401).json({
            success: false,
            message: 'Token is not valid'
        });
    }
};

const isTeacherOrAdmin = (req, res, next) => {
    if (!['teacher', 'admin'].includes(req.user.role)) {
        return res.status(403).json({ success: false, message: 'Access denied. Teacher or Admin role required.' });
    }
    next();
};

// ===================================================================
// *** RESULT ACCESS CHECK MIDDLEWARE ***
// ===================================================================
const checkResultAccess = async (req, res, next) => {
    try {
        // Only apply to student role checking results
        if (req.user && req.user.role === 'student') {
            const student = await Student.findById(req.user.id)
                .populate('classId', 'name level section resultAccessBlocked resultBlockReason');
            
            if (!student) {
                return res.status(404).json({
                    success: false,
                    message: 'Student not found',
                    code: 'STUDENT_NOT_FOUND'
                });
            }

            // ==========================================
            // CHECK 1: FEES_BLOCKED
            // ==========================================
            if (student.owingFees && !student.feesAccessGranted) {
                console.log(`[RESULT ACCESS] FEES_BLOCKED for student: ${student.admissionNumber}`);
                return res.status(403).json({
                    success: false,
                    message: 'Access denied. Please contact the school administration regarding your outstanding fees.',
                    code: 'FEES_BLOCKED',
                    data: {
                        blocked: true,
                        blockLevel: 'fees',
                        blockReason: 'Outstanding school fees'
                    }
                });
            }

            // ==========================================
            // CHECK 2: STUDENT_BLOCKED
            // ==========================================
            if (student.resultAccessBlocked) {
                console.log(`[RESULT ACCESS] STUDENT_BLOCKED for student: ${student.admissionNumber}`);
                return res.status(403).json({
                    success: false,
                    message: student.resultBlockReason || 'Your access to results has been blocked by the school administration.',
                    code: 'STUDENT_BLOCKED',
                    data: {
                        blocked: true,
                        blockLevel: 'student',
                        blockReason: student.resultBlockReason,
                        blockedAt: student.resultBlockedAt,
                        blockedBy: 'Administration'
                    }
                });
            }

            // ==========================================
            // CHECK 3: CLASS_BLOCKED
            // ==========================================
            if (student.classId && student.classId.resultAccessBlocked) {
                console.log(`[RESULT ACCESS] CLASS_BLOCKED for student: ${student.admissionNumber}, class: ${student.classId.name}`);
                return res.status(403).json({
                    success: false,
                    message: student.classId.resultBlockReason || `Result access is currently blocked for ${student.classId.name} ${student.classId.section || ''}. Please contact the school administration.`,
                    code: 'CLASS_BLOCKED',
                    data: {
                        blocked: true,
                        blockLevel: 'class',
                        blockReason: student.classId.resultBlockReason,
                        blockedAt: student.classId.resultBlockedAt,
                        className: student.classId.name,
                        classSection: student.classId.section
                    }
                });
            }

            // ==========================================
            // CHECK 4 & 5: RESULT SCHEDULE (NOT_YET_AVAILABLE / DEADLINE_PASSED)
            // ==========================================
            const activeTerm = await Term.findOne({ status: 'active', isActive: true });
            if (activeTerm) {
                const schedule = await ResultAccessSchedule.findOne({
                    termId: activeTerm._id,
                    isActive: true
                });

                if (schedule) {
                    const now = new Date();
                    const startTime = new Date(schedule.resultStartTime);
                    const deadline = new Date(schedule.resultDeadline);

                    // CHECK 4: RESULTS_NOT_YET_AVAILABLE
                    if (now < startTime) {
                        const timeUntilStart = startTime - now;
                        const hoursUntil = Math.floor(timeUntilStart / (1000 * 60 * 60));
                        const minutesUntil = Math.floor((timeUntilStart % (1000 * 60 * 60)) / (1000 * 60));

                        let timeDisplay = '';
                        if (hoursUntil > 24) {
                            const daysUntil = Math.floor(hoursUntil / 24);
                            timeDisplay = `Results will be available in ${daysUntil} day(s)`;
                        } else if (hoursUntil > 0) {
                            timeDisplay = `Results will be available in ${hoursUntil} hour(s) and ${minutesUntil} minute(s)`;
                        } else {
                            timeDisplay = `Results will be available in ${minutesUntil} minute(s)`;
                        }

                        console.log(`[RESULT ACCESS] RESULTS_NOT_YET_AVAILABLE for student: ${student.admissionNumber}`);
                        return res.status(403).json({
                            success: false,
                            message: schedule.message || 'Results are not yet available.',
                            code: 'RESULTS_NOT_YET_AVAILABLE',
                            data: {
                                blocked: false,
                                scheduleActive: true,
                                status: 'before_start',
                                resultStartTime: schedule.resultStartTime,
                                resultDeadline: schedule.resultDeadline,
                                currentTime: now,
                                timeDisplay: timeDisplay
                            }
                        });
                    }

                    // CHECK 5: RESULTS_DEADLINE_PASSED
                    if (now > deadline) {
                        console.log(`[RESULT ACCESS] RESULTS_DEADLINE_PASSED for student: ${student.admissionNumber}`);
                        return res.status(403).json({
                            success: false,
                            message: 'The result viewing period has ended. Please contact the school administration if you need access.',
                            code: 'RESULTS_DEADLINE_PASSED',
                            data: {
                                blocked: false,
                                scheduleActive: true,
                                status: 'deadline_passed',
                                resultStartTime: schedule.resultStartTime,
                                resultDeadline: schedule.resultDeadline,
                                currentTime: now,
                                timeDisplay: 'Result viewing deadline has passed'
                            }
                        });
                    }

                    // Within valid time - attach schedule info to request
                    req.resultSchedule = {
                        resultStartTime: schedule.resultStartTime,
                        resultDeadline: schedule.resultDeadline,
                        isActive: true
                    };
                }
            }
        }
        
        next();
    } catch (error) {
        console.error('[RESULT ACCESS CHECK] Error:', error);
        res.status(500).json({
            success: false,
            message: 'Error checking result access',
            code: 'ACCESS_CHECK_ERROR'
        });
    }
};

// Public version for /student/check-results (no auth required)
const checkPublicResultAccess = async (req, res, next) => {
    try {
        const { admissionNumber, firstName } = req.body;
        
        if (!admissionNumber || !firstName) {
            return next(); // Let the main handler validate
        }

        const cleanAdmissionNumber = admissionNumber.trim();
        const cleanFirstName = firstName.trim();

        const student = await Student.findOne({
            admissionNumber: { $regex: `^${cleanAdmissionNumber}$`, $options: 'i' },
            firstName: { $regex: `^${cleanFirstName}$`, $options: 'i' },
            isDeleted: { $ne: true }
        }).populate('classId', 'name level section resultAccessBlocked resultBlockReason');

        if (!student) {
            return next(); // Let the main handler return 404
        }

        // ==========================================
        // CHECK 1: FEES_BLOCKED
        // ==========================================
        if (student.owingFees && !student.feesAccessGranted) {
            console.log(`[PUBLIC RESULT ACCESS] FEES_BLOCKED for: ${cleanAdmissionNumber}`);
            return res.status(403).json({
                success: false,
                message: 'Access denied. Please contact the school administration regarding your outstanding fees.',
                code: 'FEES_BLOCKED',
                data: {
                    blocked: true,
                    blockLevel: 'fees',
                    blockReason: 'Outstanding school fees'
                }
            });
        }

        // ==========================================
        // CHECK 2: STUDENT_BLOCKED
        // ==========================================
        if (student.resultAccessBlocked) {
            console.log(`[PUBLIC RESULT ACCESS] STUDENT_BLOCKED for: ${cleanAdmissionNumber}`);
            return res.status(403).json({
                success: false,
                message: student.resultBlockReason || 'Your access to results has been blocked by the school administration.',
                code: 'STUDENT_BLOCKED',
                data: {
                    blocked: true,
                    blockLevel: 'student',
                    blockReason: student.resultBlockReason,
                    blockedAt: student.resultBlockedAt,
                    blockedBy: 'Administration'
                }
            });
        }

        // ==========================================
        // CHECK 3: CLASS_BLOCKED
        // ==========================================
        if (student.classId && student.classId.resultAccessBlocked) {
            console.log(`[PUBLIC RESULT ACCESS] CLASS_BLOCKED for: ${cleanAdmissionNumber}`);
            return res.status(403).json({
                success: false,
                message: student.classId.resultBlockReason || `Result access is currently blocked for ${student.classId.name} ${student.classId.section || ''}. Please contact the school administration.`,
                code: 'CLASS_BLOCKED',
                data: {
                    blocked: true,
                    blockLevel: 'class',
                    blockReason: student.classId.resultBlockReason,
                    blockedAt: student.classId.resultBlockedAt,
                    className: student.classId.name,
                    classSection: student.classId.section
                }
            });
        }

        // ==========================================
        // CHECK 4 & 5: RESULT SCHEDULE
        // ==========================================
        const activeTerm = await Term.findOne({ status: 'active', isActive: true });
        if (activeTerm) {
            const schedule = await ResultAccessSchedule.findOne({
                termId: activeTerm._id,
                isActive: true
            });

            if (schedule) {
                const now = new Date();
                const startTime = new Date(schedule.resultStartTime);
                const deadline = new Date(schedule.resultDeadline);

                // CHECK 4: RESULTS_NOT_YET_AVAILABLE
                if (now < startTime) {
                    const timeUntilStart = startTime - now;
                    const hoursUntil = Math.floor(timeUntilStart / (1000 * 60 * 60));
                    const minutesUntil = Math.floor((timeUntilStart % (1000 * 60 * 60)) / (1000 * 60));

                    let timeDisplay = '';
                    if (hoursUntil > 24) {
                        const daysUntil = Math.floor(hoursUntil / 24);
                        timeDisplay = `Results will be available in ${daysUntil} day(s)`;
                    } else if (hoursUntil > 0) {
                        timeDisplay = `Results will be available in ${hoursUntil} hour(s) and ${minutesUntil} minute(s)`;
                    } else {
                        timeDisplay = `Results will be available in ${minutesUntil} minute(s)`;
                    }

                    console.log(`[PUBLIC RESULT ACCESS] RESULTS_NOT_YET_AVAILABLE for: ${cleanAdmissionNumber}`);
                    return res.status(403).json({
                        success: false,
                        message: schedule.message || 'Results are not yet available.',
                        code: 'RESULTS_NOT_YET_AVAILABLE',
                        data: {
                            blocked: false,
                            scheduleActive: true,
                            status: 'before_start',
                            resultStartTime: schedule.resultStartTime,
                            resultDeadline: schedule.resultDeadline,
                            currentTime: now,
                            timeDisplay: timeDisplay
                        }
                    });
                }

                // CHECK 5: RESULTS_DEADLINE_PASSED
                if (now > deadline) {
                    console.log(`[PUBLIC RESULT ACCESS] RESULTS_DEADLINE_PASSED for: ${cleanAdmissionNumber}`);
                    return res.status(403).json({
                        success: false,
                        message: 'The result viewing period has ended. Please contact the school administration if you need access.',
                        code: 'RESULTS_DEADLINE_PASSED',
                        data: {
                            blocked: false,
                            scheduleActive: true,
                            status: 'deadline_passed',
                            resultStartTime: schedule.resultStartTime,
                            resultDeadline: schedule.resultDeadline,
                            currentTime: now,
                            timeDisplay: 'Result viewing deadline has passed'
                        }
                    });
                }

                // Store schedule info for the main handler
                req.resultSchedule = {
                    resultStartTime: schedule.resultStartTime,
                    resultDeadline: schedule.resultDeadline,
                    isActive: true
                };
            }
        }

        // Store student for main handler
        req.checkedStudent = student;
        next();
    } catch (error) {
        console.error('[PUBLIC RESULT ACCESS CHECK] Error:', error);
        res.status(500).json({
            success: false,
            message: 'Error checking result access',
            code: 'ACCESS_CHECK_ERROR'
        });
    }
};

// 7. Validation Middleware
const validate = {
    createClass: (req, res, next) => {
        const { name, level, section, session, teacherId, capacity } = req.body;

        if (!name || !level || !section || !session || !teacherId || !capacity) {
            return res.status(400).json({
                success: false,
                message: 'All required fields must be provided'
            });
        }

        if (name.length < 2 || name.length > 100) {
            return res.status(400).json({
                success: false,
                message: 'Class name must be between 2 and 100 characters'
            });
        }

        if (capacity < 1 || capacity > 200) {
            return res.status(400).json({
                success: false,
                message: 'Capacity must be between 1 and 200'
            });
        }

        if (section.length > 10) {
            return res.status(400).json({
                success: false,
                message: 'Section cannot exceed 10 characters'
            });
        }

        next();
    },

    updateClass: (req, res, next) => {
        const { name, level, section, session, teacherId, capacity } = req.body;

        if (!name || !level || !section || !session || !teacherId || !capacity) {
            return res.status(400).json({
                success: false,
                message: 'All required fields must be provided'
            });
        }

        if (name.length < 2 || name.length > 100) {
            return res.status(400).json({
                success: false,
                message: 'Class name must be between 2 and 100 characters'
            });
        }

        if (capacity < 1 || capacity > 200) {
            return res.status(400).json({
                success: false,
                message: 'Capacity must be between 1 and 200'
            });
        }

        next();
    }
};

// 8. Authentication Routes

app.post('/login', async (req, res) => {
    const { role, ...credentials } = req.body;

    try {
        let user;
        if (role === 'admin') {
            user = await Admin.findOne({ username: credentials.username });
            if (user && await bcrypt.compare(credentials.password, user.password)) {
                const token = jwt.sign({ id: user._id, role: 'admin', name: user.name }, process.env.JWT_SECRET, { expiresIn: '24h' });
                return res.json({ success: true, token, user: { _id: user._id, name: user.name, username: user.username, role: 'admin' } });
            }
        } else if (role === 'teacher') {
            user = await Teacher.findOne({ username: credentials.username });
            if (user && await bcrypt.compare(credentials.password, user.password)) {

                // ✅ TRACK LAST LOGIN — add these 3 lines
                const loginIP = req.ip || req.headers['x-forwarded-for'] || '';
                const loginDevice = req.headers['user-agent'] || '';
                await Teacher.findByIdAndUpdate(user._id, {
                    lastLogin: new Date(),
                    lastLoginIP: loginIP,
                    lastLoginDevice: loginDevice
                });

                const token = jwt.sign({ id: user._id, role: 'teacher' }, process.env.JWT_SECRET, { expiresIn: '24h' });
                return res.json({ success: true, token, user: { _id: user._id, firstName: user.firstName, lastName: user.lastName, username: user.username, role: 'teacher' } });
            }
        } else if (role === 'student') {
            user = await Student.findOne({ admissionNumber: credentials.admissionNumber });
            if (user && user.firstName === credentials.firstName) {
                const token = jwt.sign({ id: user._id, role: 'student' }, process.env.JWT_SECRET, { expiresIn: '24h' });
                return res.json({ success: true, token, user: { _id: user._id, firstName: user.firstName, lastName: user.lastName, admissionNumber: user.admissionNumber, role: 'student' } });
            }
        }

        res.status(401).json({ success: false, message: 'Invalid credentials' });

    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

app.post('/login/teacher', async (req, res) => {
    const { username, password } = req.body;

    if (!username || !password) {
        return res.status(400).json({
            success: false,
            message: 'Username and password are required.'
        });
    }

    try {
        const teacher = await Teacher.findOne({ username });

        if (!teacher) {
            return res.status(401).json({
                success: false,
                message: 'Invalid credentials.'
            });
        }

        const isMatch = await bcrypt.compare(password, teacher.password);

        if (!isMatch) {
            return res.status(401).json({
                success: false,
                message: 'Invalid credentials.'
            });
        }

        // ✅ CRITICAL: Update last login fields BEFORE sending response
        const loginIP = req.ip || req.headers['x-forwarded-for'] || '';
        const loginDevice = req.headers['user-agent'] || '';

        await Teacher.findByIdAndUpdate(teacher._id, {
            lastLogin: new Date(),
            lastLoginIP: loginIP,
            lastLoginDevice: loginDevice
        });

        const payload = {
            id: teacher._id,
            role: 'teacher',
        };

        jwt.sign(
            payload,
            process.env.JWT_SECRET,
            { expiresIn: '24h' },
            (err, token) => {
                if (err) throw err;
                res.status(200).json({
                    success: true,
                    token,
                    user: {
                        _id: teacher._id,
                        username: teacher.username,
                        firstName: teacher.firstName,
                        lastName: teacher.lastName,
                        role: 'teacher'
                    }
                });
            }
        );

    } catch (err) {
        console.error('Teacher login error:', err.message);
        res.status(500).send('Server error');
    }
});

app.post('/login/student', async (req, res) => {
    const { admissionNumber, firstName, lastName } = req.body;

    if (!admissionNumber || !firstName) {
        return res.status(400).json({
            success: false,
            message: 'Admission Number and First Name are required.'
        });
    }

    try {
        // ✅ CLEAN INPUTS
        const cleanAdmissionNumber = admissionNumber.trim();
        const cleanFirstName = firstName.trim();
        const cleanLastName = lastName ? lastName.trim() : null;

               // ✅ CASE-INSENSITIVE QUERY (Hides deleted students)
        const student = await Student.findOne({
            admissionNumber: { $regex: `^${cleanAdmissionNumber}$`, $options: 'i' },
            firstName: { $regex: `^${cleanFirstName}$`, $options: 'i' },
            isDeleted: { $ne: true }
        });

        if (!student) {
            return res.status(401).json({
                success: false,
                message: 'Invalid admission number or first name.'
            });
        }

        if (cleanLastName && student.lastName && student.lastName.toLowerCase() !== cleanLastName.toLowerCase()) {
            return res.status(401).json({
                success: false,
                message: 'Invalid credentials.'
            });
        }

        // ===================================================================
        // *** FEES ACCESS CHECK ***
        // ===================================================================
        if (student.owingFees && !student.feesAccessGranted) {
            return res.status(403).json({
                success: false,
                message: 'Access denied. Please contact the school administration regarding your outstanding fees.',
                code: 'FEES_BLOCKED'
            });
        }
        // ===================================================================
        // *** END OF FEES ACCESS CHECK ***
        // ===================================================================

        const payload = {
            id: student._id,
            role: 'student',
        };

        jwt.sign(
            payload,
            process.env.JWT_SECRET,
            { expiresIn: '24h' },
            (err, token) => {
                if (err) throw err;
                res.status(200).json({
                    success: true,
                    token,
                    user: {
                        _id: student._id,
                        firstName: student.firstName,
                        lastName: student.lastName,
                        admissionNumber: student.admissionNumber,
                        role: 'student'
                    }
                });
            }
        );

    } catch (err) {
        console.error('Student login error:', err.message);
        res.status(500).send('Server error');
    }
});
// ===================================================================
// *** DASHBOARD AND COUNT ROUTES ***
// ===================================================================

app.get('/teachers/count', authenticateToken, async (req, res) => {
    try {
        const count = await Teacher.countDocuments();
        res.json({ success: true, count });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

app.get('/students/count', authenticateToken, async (req, res) => {
    try {
        const count = await Student.countDocuments({ isDeleted: { $ne: true } });
        res.json({ success: true, count });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

app.get('/classes/count', authenticateToken, async (req, res) => {
    try {
        const count = await Class.countDocuments({ isActive: true });
        res.json({ success: true, count });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

app.get('/subjects/count', authenticateToken, async (req, res) => {
    try {
        const count = await Subject.countDocuments();
        res.json({ success: true, count });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

app.get('/questions/count', authenticateToken, async (req, res) => {
    try {
        const count = await Question.countDocuments();
        res.json({ success: true, count });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

app.get('/tests/count', authenticateToken, async (req, res) => {
    try {
        const count = await Test.countDocuments({ isActive: true });
        res.json({ success: true, count });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

app.get('/dashboard/stats', authenticateToken, async (req, res) => {
    try {
        if (req.user.role === 'admin' || req.user.role === 'teacher') {
            const [
                teachersCount,
                studentsCount,
                classesCount,
                subjectsCount,
                questionsCount,
                testsCount
            ] = await Promise.all([
                Teacher.countDocuments(),
                Student.countDocuments(),
                Class.countDocuments({ isActive: true }),
                Subject.countDocuments(),
                Question.countDocuments(),
                Test.countDocuments({ isActive: true })
            ]);

            return res.json({
                success: true,
                data: {
                    teachers: teachersCount,
                    students: studentsCount,
                    classes: classesCount,
                    subjects: subjectsCount,
                    questions: questionsCount,
                    tests: testsCount
                }
            });
        }

        if (req.user.role === 'student') {
                    const student = await Student.findOne({ _id: req.user.id, isDeleted: { $ne: true } });
            if (!student) {
                return res.status(404).json({ success: false, message: 'Student not found' });
            }

            const now = new Date();
            const availableTestsCount = await Test.countDocuments({
                classId: student.classId,
                isActive: true,
                startDate: { $lte: now },
                endDate: { $gte: now }
            });

            const takenTestsCount = student.testResults.length;

            return res.json({
                success: true,
                data: {
                    availableTests: availableTestsCount,
                    takenTests: takenTestsCount,
                }
            });
        }

        res.json({
            success: true,
            data: {}
        });
    } catch (error) {
        console.error('Error fetching dashboard stats:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

// ===================================================================
// *** LAST TEACHER LOGINS ENDPOINT ***
// ===================================================================
// ===================================================================
// *** LAST TEACHER LOGINS ENDPOINT ***
// ===================================================================
app.get('/dashboard/teacher-logins', authenticateToken, async (req, res) => {
    try {
        if (!['admin', 'teacher'].includes(req.user.role)) {
            return res.status(403).json({ 
                success: false, 
                message: 'Access denied.' 
            });
        }

        // ✅ FIX: Handle both cases - field might not exist yet on old documents
        const teachers = await Teacher.find({
            $or: [
                { lastLogin: { $ne: null } },
                { lastLogin: { $exists: true } }
            ]
        })
            .select('firstName lastName email lastLogin lastLoginIP lastLoginDevice')
            .sort({ lastLogin: -1 })
            .limit(10)
            .lean();

        const formattedLogins = teachers
            .filter(t => t.lastLogin != null) // Extra safety filter
            .map(teacher => ({
                _id: teacher._id,
                name: `${teacher.firstName} ${teacher.lastName}`,
                firstName: teacher.firstName,
                lastName: teacher.lastName,
                email: teacher.email,
                lastLogin: teacher.lastLogin,
                device: teacher.lastLoginDevice || '',
                ip: teacher.lastLoginIP || ''
            }));

        console.log(`[TEACHER LOGINS] Fetched ${formattedLogins.length} recent teacher logins`);

        res.json({
            success: true,
            data: formattedLogins
        });

    } catch (error) {
        console.error('[TEACHER LOGINS] Error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Internal server error', 
            error: error.message 
        });
    }
});

app.get('/student/dashboard', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'student') {
            return res.status(403).json({ success: false, message: 'Access denied. Student role required.' });
        }

                const student = await Student.findOne({ _id: req.user.id, isDeleted: { $ne: true } }).populate('classId', 'name level section');
        if (!student) {
            return res.status(404).json({ success: false, message: 'Student not found' });
        }

        const now = new Date();
        const availableTests = await Test.find({
            classId: student.classId._id,
            isActive: true,
            startDate: { $lte: now },
            endDate: { $gte: now }
        })
            .populate('subjectId', 'name')
            .select('title duration startDate endDate')
            .sort({ startDate: 1 });

        const recentResults = student.testResults
            .sort((a, b) => new Date(b.date) - new Date(a.date))
            .slice(0, 5);

        const detailedResults = await Promise.all(
            recentResults.map(async (result) => {
                const test = await Test.findById(result.testId)
                    .populate('subjectId', 'name')
                    .select('title');

                return {
                    ...result.toObject(),
                    testTitle: test ? test.title : 'Unknown Test',
                    subjectName: test && test.subjectId ? test.subjectId.name : 'Unknown Subject'
                };
            })
        );

        res.json({
            success: true,
            data: {
                student: {
                    _id: student._id,
                    firstName: student.firstName,
                    lastName: student.lastName,
                    admissionNumber: student.admissionNumber,
                    class: student.classId
                },
                availableTests,
                recentResults: detailedResults,
                stats: {
                    totalTests: student.testResults.length,
                    averageScore: student.testResults.length > 0
                        ? Math.round(student.testResults.reduce((sum, result) => sum + result.percentage, 0) / student.testResults.length)
                        : 0
                }
            }
        });
    } catch (error) {
        console.error('Error fetching student dashboard:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

// ===================================================================
// *** TEACHER ROUTES ***
// ===================================================================

app.get('/teachers', authenticateToken, async (req, res) => {
    try {
        const teachers = await Teacher.find().populate('subjects');
        res.json({ success: true, data: teachers });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

app.post('/teachers', authenticateToken, async (req, res) => {
    try {
        const { password, ...teacherData } = req.body;
        const hashedPassword = await bcrypt.hash(password, 10);
        const teacher = new Teacher({ ...teacherData, password: hashedPassword });
        await teacher.save();
        res.status(201).json({ success: true, data: teacher });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

app.put('/teachers/:id', authenticateToken, async (req, res) => {
    try {
        const { password, ...updateData } = req.body;

        if (password && password.trim() !== '') {
            const salt = await bcrypt.genSalt(10);
            updateData.password = await bcrypt.hash(password, salt);
        }

        const teacher = await Teacher.findByIdAndUpdate(
            req.params.id,
            updateData,
            { new: true, runValidators: true }
        ).populate('subjects');

        if (!teacher) {
            return res.status(404).json({ success: false, message: 'Teacher not found' });
        }

        res.json({ success: true, data: teacher });
    } catch (error) {
        console.error('Error updating teacher:', error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

app.delete('/teachers/:id', authenticateToken, async (req, res) => {
    try {
        const teacherId = req.params.id;

        // Verify teacher exists
        const teacher = await Teacher.findById(teacherId);
        if (!teacher) {
            return res.status(404).json({ success: false, message: 'Teacher not found' });
        }

        // 1. Delete all assigned subjects (TeacherAssignment records)
        const assignmentDeleteResult = await TeacherAssignment.deleteMany({ 
            teacher_id: teacherId 
        });

        // 2. CA entries are NOT deleted - they remain in the system
        //    This preserves student scores even after teacher is removed

        // 3. Delete the teacher document
        await Teacher.findByIdAndDelete(teacherId);

        console.log(`[DELETE TEACHER] Deleted teacher ${teacher.firstName} ${teacher.lastName}. Removed ${assignmentDeleteResult.deletedCount} subject assignment(s). CA entries preserved.`);

        res.json({ 
            success: true, 
            message: 'Teacher deleted successfully. Their assigned subjects have been removed, but all CA entries remain intact.' 
        });

    } catch (error) {
        console.error('Error deleting teacher:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// ===================================================================
// *** SUBJECT ROUTES ***
// ===================================================================

app.get('/subjects', authenticateToken, async (req, res) => {
    try {
        const subjects = await Subject.find();
        res.json({ success: true, data: subjects });
    } catch (error) {
        console.error('Error fetching subjects:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

app.post('/subjects', authenticateToken, async (req, res) => {
    try {
        const subject = new Subject(req.body);
        await subject.save();
        res.status(201).json({ success: true, data: subject });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

app.put('/subjects/:id', authenticateToken, async (req, res) => {
    try {
        const { name, code, classLevel, description } = req.body;

        const subject = await Subject.findById(req.params.id);
        if (!subject) {
            return res.status(404).json({
                success: false,
                message: 'Subject not found'
            });
        }

        if (code && code !== subject.code) {
            const existingSubject = await Subject.findOne({
                code: code,
                _id: { $ne: req.params.id }
            });
            if (existingSubject) {
                return res.status(400).json({
                    success: false,
                    message: 'Subject code already exists'
                });
            }
        }

        if (name && name !== subject.name) {
            const existingSubject = await Subject.findOne({
                name: name,
                _id: { $ne: req.params.id }
            });
            if (existingSubject) {
                return res.status(400).json({
                    success: false,
                    message: 'Subject name already exists'
                });
            }
        }

        const updatedSubject = await Subject.findByIdAndUpdate(
            req.params.id,
            { name, code, classLevel, description },
            { new: true, runValidators: true }
        );

        res.json({
            success: true,
            message: 'Subject updated successfully',
            data: updatedSubject
        });
    } catch (error) {
        console.error('Error updating subject:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

app.delete('/subjects/:id', authenticateToken, async (req, res) => {
    try {
        const relatedQuestions = await Question.countDocuments({ subjectId: req.params.id });
        if (relatedQuestions > 0) {
            return res.status(400).json({
                success: false,
                message: `Cannot delete subject. It is used by ${relatedQuestions} question(s).`
            });
        }

        const relatedClasses = await Class.countDocuments({ subjects: req.params.id });
        if (relatedClasses > 0) {
            return res.status(400).json({
                success: false,
                message: `Cannot delete subject. It is assigned to ${relatedClasses} class(es).`
            });
        }

        await Subject.findByIdAndDelete(req.params.id);
        res.json({ success: true, message: 'Subject deleted successfully' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

app.get('/subjects/by-class/:classId', authenticateToken, async (req, res) => {
    try {
        const { classId } = req.params;

        const classData = await Class.findById(classId).select('subjects');
        if (!classData) {
            return res.status(404).json({
                success: false,
                message: 'Class not found'
            });
        }

        const subjects = await Subject.find({ _id: { $in: classData.subjects } });

        res.json({
            success: true,
            data: subjects
        });
    } catch (error) {
        console.error('Error fetching subjects for class:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

// ===================================================================
// *** CLASS ROUTES ***
// ===================================================================

app.get('/classes', authenticateToken, async (req, res) => {
    try {
        // Change default limit from 10 to a higher number
        const { page = 1, limit = 1000, search, level, teacherId, all } = req.query;
        
        const query = { isActive: true };

        if (search) {
            query.name = { $regex: search, $options: 'i' };
        }

        if (level) {
            query.level = level;
        }

        if (teacherId) {
            query.teacherId = teacherId;
        }

        // If 'all' parameter is passed, return all classes without pagination
        if (all === 'true' || all === '1') {
            const classes = await Class.find(query)
                .populate('teacherId', 'firstName lastName email')
                .populate('subjects', 'name code')
                .sort({ name: 1, section: 1 });

            const total = classes.length;

            return res.json({
                success: true,
                data: classes,
                pagination: {
                    page: 1,
                    limit: total,
                    total,
                    pages: 1
                }
            });
        }

        // Original paginated response - but with higher default limit
        const skip = (page - 1) * limit;

        const classes = await Class.find(query)
            .populate('teacherId', 'firstName lastName email')
            .populate('subjects', 'name code')
            .sort({ name: 1, section: 1 })
            .skip(skip)
            .limit(parseInt(limit));

        const total = await Class.countDocuments(query);

        res.json({
            success: true,
            data: classes,
            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total,
                pages: Math.ceil(total / limit)
            }
        });
    } catch (error) {
        console.error('Error fetching classes:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

app.get('/classes/:id', authenticateToken, async (req, res) => {
    try {
        const classData = await Class.findById(req.params.id)
            .populate('teacherId', 'firstName lastName email')
            .populate('subjects', 'name code description')
            .populate('students', 'firstName lastName admissionNumber');

        if (!classData) {
            return res.status(404).json({
                success: false,
                message: 'Class not found'
            });
        }

        res.json({
            success: true,
            data: classData
        });
    } catch (error) {
        console.error('Error fetching class:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

app.post('/classes', authenticateToken, validate.createClass, async (req, res) => {
    try {
        const teacher = await Teacher.findById(req.body.teacherId);
        if (!teacher) {
            return res.status(400).json({
                success: false,
                message: 'Teacher not found'
            });
        }

        if (req.body.subjects && req.body.subjects.length > 0) {
            const subjectCount = await Subject.countDocuments({ _id: { $in: req.body.subjects } });
            if (subjectCount !== req.body.subjects.length) {
                return res.status(400).json({
                    success: false,
                    message: 'One or more subjects not found'
                });
            }
        }

        const classData = new Class(req.body);
        await classData.save();

        await classData.populate(['teacherId', 'subjects']);

        res.status(201).json({
            success: true,
            message: 'Class created successfully',
            data: classData
        });
    } catch (error) {
        console.error('Error creating class:', error);

        if (error.code === 11000) {
            return res.status(400).json({
                success: false,
                message: 'Class with this name, level, section, and session already exists'
            });
        }

        if (error.code === 'DUPLICATE_CLASS') {
            return res.status(400).json({
                success: false,
                message: error.message
            });
        }

        if (error.name === 'ValidationError') {
            const errors = Object.values(error.errors).map(err => err.message);
            return res.status(400).json({
                success: false,
                message: 'Validation error',
                errors
            });
        }

        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

app.put('/classes/:id', authenticateToken, validate.updateClass, async (req, res) => {
    try {
        const existingClass = await Class.findById(req.params.id);

        if (!existingClass) {
            return res.status(404).json({
                success: false,
                message: 'Class not found'
            });
        }

        const duplicateClass = await Class.findOne({
            _id: { $ne: req.params.id },
            name: req.body.name,
            level: req.body.level,
            section: req.body.section,
            session: req.body.session
        });

        if (duplicateClass) {
            return res.status(400).json({
                success: false,
                message: 'Class with this name, level, section, and session already exists'
            });
        }

        const updatedClass = await Class.findByIdAndUpdate(
            req.params.id,
            req.body,
            { new: true, runValidators: true }
        ).populate(['teacherId', 'subjects']);

        res.json({
            success: true,
            message: 'Class updated successfully',
            data: updatedClass
        });
    } catch (error) {
        console.error('Error updating class:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

app.delete('/classes/:id', authenticateToken, async (req, res) => {
    try {
        const classToDelete = await Class.findById(req.params.id);

        if (!classToDelete) {
            return res.status(404).json({
                success: false,
                message: 'Class not found'
            });
        }

        const studentCount = await Student.countDocuments({ classId: req.params.id });
        if (studentCount > 0) {
            return res.status(400).json({
                success: false,
                message: 'Cannot delete class with enrolled students.',
                studentCount
            });
        }

        await Class.findByIdAndUpdate(req.params.id, { isActive: false });

        res.json({
            success: true,
            message: 'Class deleted successfully'
        });
    } catch (error) {
        console.error('Error deleting class:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

app.get('/classes/teacher/:teacherId', authenticateToken, async (req, res) => {
    try {
        if (req.user.role === 'teacher' && req.user.id !== req.params.teacherId) {
            return res.status(403).json({ 
                success: false, 
                message: 'Access denied.' 
            });
        }

        const classes = await Class.find({
            teacherId: req.params.teacherId,
            isActive: true
        })
            .populate('subjects', 'name code')
            .populate('students', 'firstName lastName admissionNumber gender')
            .sort({ name: 1, section: 1 });

        res.json({
            success: true,
            data: classes
        });
    } catch (error) {
        console.error('Error fetching teacher classes:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

app.get('/classes-with-subjects/:id', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;

        const classData = await Class.findById(id);
        if (!classData) {
            return res.status(404).json({
                success: false,
                message: 'Class not found'
            });
        }

        const matchingSubjects = await Subject.find({
            $or: [
                { classLevel: classData.level },
                { classLevel: classData.name }
            ]
        });

        res.json({
            success: true,
            data: {
                ...classData.toObject(),
                subjects: matchingSubjects
            }
        });
    } catch (error) {
        console.error('Error fetching class with subjects:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});


// GET all classes for dropdown selection (no pagination)
app.get('/classes/all', authenticateToken, async (req, res) => {
    try {
        const { search, level, session } = req.query;
        
        const query = { isActive: true };

        if (search) {
            query.name = { $regex: search, $options: 'i' };
        }

        if (level) {
            query.level = level;
        }

        if (session) {
            query.session = session;
        }

        const classes = await Class.find(query)
            .select('name level section session teacherId')  // Keep teacherId in select
            .populate('teacherId', 'firstName lastName email')  // ADD THIS LINE
            .sort({ name: 1, section: 1 });

        res.json({
            success: true,
            data: classes
        });
    } catch (error) {
        console.error('Error fetching all classes:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

// ===================================================================
// *** STUDENT ROUTES ***
// ===================================================================

app.get('/students', authenticateToken, async (req, res) => {
    try {
        const students = await Student.find({ isDeleted: { $ne: true } }).populate('classId');
        res.json({ success: true, data: students });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// ===================================================================
// *** RECYCLE BIN ROUTES — MUST be before /students/:id ***
// ===================================================================

// GET - View all deleted students
app.get('/students/recycle-bin', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        const deletedStudents = await Student.find({ isDeleted: true }).populate('classId', 'name level section');
        
        res.json({ success: true, data: deletedStudents });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// PATCH - Restore a student from recycle bin
app.patch('/students/recycle-bin/:id/restore', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        const student = await Student.findById(req.params.id);
        if (!student || !student.isDeleted) {
            return res.status(404).json({ success: false, message: 'Student not found in recycle bin.' });
        }

        const studentId = req.params.id;

        // Restore student
        student.isDeleted = false;
        await student.save();

        // Restore all associated data
        await Promise.all([
            student.classId 
                ? Class.findByIdAndUpdate(student.classId, { $addToSet: { students: studentId } }) 
                : Promise.resolve(),
            
            ContinuousAssessment.updateMany({ studentId: studentId }, { $set: { isActive: true } }),
            TeacherComment.updateMany({ studentId: studentId }, { $set: { isActive: true } }),
            ClassTeacherComment.updateMany({ student_id: studentId }, { $set: { isActive: true } }),
            PrincipalComment.updateMany({ studentId: studentId }, { $set: { isActive: true } }),
            Attendance.updateMany({ student_id: studentId }, { $set: { isActive: true } }),
            StudentSubmission.updateMany({ studentId: studentId }, { $set: { isActive: true } })
        ]);

        console.log(`[RECYCLE BIN] Student ${student.firstName} ${student.lastName} restored successfully.`);

        res.json({ 
            success: true, 
            message: `Student "${student.firstName} ${student.lastName}" and all associated records have been restored.` 
        });
    } catch (error) {
        console.error('[RECYCLE BIN RESTORE] Error:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// DELETE - Permanently delete student and ALL their data forever
app.delete('/students/recycle-bin/:id/permanent', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        const student = await Student.findById(req.params.id);
        if (!student) {
            return res.status(404).json({ success: false, message: 'Student not found.' });
        }

        const studentId = req.params.id;

        // Permanently delete from ALL collections
        await Promise.all([
            student.classId 
                ? Class.findByIdAndUpdate(student.classId, { $pull: { students: studentId } }) 
                : Promise.resolve(),
            
            ContinuousAssessment.deleteMany({ studentId: studentId }),
            TeacherComment.deleteMany({ studentId: studentId }),
            ClassTeacherComment.deleteMany({ student_id: studentId }),
            PrincipalComment.deleteMany({ studentId: studentId }),
            Attendance.deleteMany({ student_id: studentId }),
            StudentSubmission.deleteMany({ studentId: studentId })
        ]);

        // Finally, delete the student document itself
        await Student.findByIdAndDelete(studentId);

        console.log(`[PERM DELETE] Student ${student.firstName} ${student.lastName} permanently destroyed.`);

        res.json({ 
            success: true, 
            message: `Student "${student.firstName} ${student.lastName}" has been permanently deleted from the system.` 
        });
    } catch (error) {
        console.error('[PERM DELETE] Error:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// ===================================================================
// *** END OF RECYCLE BIN ROUTES ***
// ===================================================================

app.get('/students/:id', authenticateToken, async (req, res) => {    try {
        if (req.user.role === 'student' && req.user.id !== req.params.id) {
            return res.status(403).json({ success: false, message: 'Access denied. You can only view your own profile.' });
        }

        const student = await Student.findOne({ _id: req.params.id, isDeleted: { $ne: true } })
            .populate('classId', 'name level section');

        if (!student) {
            return res.status(404).json({
                success: false,
                message: 'Student not found'
            });
        }

        res.json({
            success: true,
            data: student
        });
    } catch (error) {
        console.error('Error fetching student:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

app.post('/students', authenticateToken, async (req, res) => {
    try {
        // Auto-generate admission number
        const admissionNumber = await generateAdmissionNumber();
        
        // Ignore any admissionNumber sent in the request body
        const { admissionNumber: _, ...studentDataWithoutAdmission } = req.body;
        
        const studentData = {
            ...studentDataWithoutAdmission,
            admissionNumber  // Use auto-generated admission number
        };
        
        const student = new Student(studentData);
        await student.save();

        if (student.classId) {
            await Class.findByIdAndUpdate(student.classId, { $push: { students: student._id } });
        }

        res.status(201).json({ 
            success: true, 
            data: student,
            message: `Student registered with admission number: ${admissionNumber}`
        });
    } catch (error) {
        // Handle duplicate admission number error (race condition)
        if (error.code === 11000 && error.keyPattern && error.keyPattern.admissionNumber) {
            try {
                const admissionNumber = await generateAdmissionNumber();
                const { admissionNumber: _, ...studentDataWithoutAdmission } = req.body;
                
                const studentData = { ...studentDataWithoutAdmission, admissionNumber };
                const student = new Student(studentData);
                await student.save();

                if (student.classId) {
                    await Class.findByIdAndUpdate(student.classId, { $push: { students: student._id } });
                }

                return res.status(201).json({ 
                    success: true, 
                    data: student,
                    message: `Student registered with admission number: ${admissionNumber}`
                });
            } catch (retryError) {
                return res.status(500).json({ success: false, message: 'Failed to generate unique admission number. Please try again.' });
            }
        }
        res.status(500).json({ success: false, message: error.message });
    }
});

// ===================================================================
// *** CLASS TEACHER COMMENTS ROUTES ***
// ===================================================================

// GET - Get all class teacher comments (admin view with filters)
app.get('/class-teacher-comments', authenticateToken, async (req, res) => {
    try {
        const { classId, class_id, term, session, studentId, student_id, teacherId, teacher_id } = req.query;
        const query = { isActive: true };

        // Support both naming conventions
        if (classId || class_id) query.class_id = classId || class_id;
        if (studentId || student_id) query.student_id = studentId || student_id;
        if (teacherId || teacher_id) query.teacher_id = teacherId || teacher_id;
        if (term) query.term = term;
        if (session) query.session = session;

        // Teachers can only see their own comments
        if (req.user.role === 'teacher') {
            query.teacher_id = req.user.id;
        }

        const comments = await ClassTeacherComment.find(query)
            .populate('student_id', 'firstName lastName admissionNumber gender')
            .populate('class_id', 'name level section')
            .populate('teacher_id', 'firstName lastName')
            .sort({ updatedAt: -1 });

        res.json({ success: true, data: comments });
    } catch (error) {
        console.error('[CLASS TEACHER COMMENTS] Error fetching comments:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// GET - Get comments by class (used by MyStudents component)
app.get('/class-teacher-comments/class/:classId', authenticateToken, async (req, res) => {
    try {
        const { classId } = req.params;
        const { term, session } = req.query;

        if (!['admin', 'teacher'].includes(req.user.role)) {
            return res.status(403).json({ success: false, message: 'Access denied.' });
        }

        const query = { class_id: classId, isActive: true };

        // Teachers can only see their own comments
        if (req.user.role === 'teacher') {
            query.teacher_id = req.user.id;
        }

        // Filter by term and session if provided
        if (term) query.term = term;
        if (session) query.session = session;

        const comments = await ClassTeacherComment.find(query)
            .populate('student_id', 'firstName lastName admissionNumber gender')
            .populate('class_id', 'name level section')
            .populate('teacher_id', 'firstName lastName')
            .sort({ 'student_id.lastName': 1, 'student_id.firstName': 1 });

        res.json({ success: true, data: comments });
    } catch (error) {
        console.error('[CLASS TEACHER COMMENTS] Error fetching class comments:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// GET - Get comment for a specific student
app.get('/class-teacher-comments/student/:studentId', authenticateToken, async (req, res) => {
    try {
        const { studentId } = req.params;
        const { class_id, term, session } = req.query;

        const query = { student_id: studentId, isActive: true };

        if (class_id) query.class_id = class_id;
        if (term) query.term = term;
        if (session) query.session = session;

        // Teachers can only see their own comments
        if (req.user.role === 'teacher') {
            query.teacher_id = req.user.id;
        }

        const comments = await ClassTeacherComment.find(query)
            .populate('student_id', 'firstName lastName admissionNumber')
            .populate('class_id', 'name level section')
            .populate('teacher_id', 'firstName lastName')
            .sort({ createdAt: -1 });

        res.json({ success: true, data: comments });
    } catch (error) {
        console.error('[CLASS TEACHER COMMENTS] Error fetching student comments:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// POST - Create class teacher comment
app.post('/class-teacher-comments', authenticateToken, async (req, res) => {
    try {
        if (!['admin', 'teacher'].includes(req.user.role)) {
            return res.status(403).json({ success: false, message: 'Access denied.' });
        }

        const { student_id, class_id, teacher_id, comment, term, session } = req.body;

        // Validate required fields
        if (!student_id || !class_id || !comment || !term || !session) {
            return res.status(400).json({ 
                success: false, 
                message: 'Student, Class, Comment, Term, and Session are required.' 
            });
        }

        // Determine teacher_id
        const finalTeacherId = teacher_id || req.user.id;

        // For teachers, verify they are the class teacher
        if (req.user.role === 'teacher') {
            const classData = await Class.findById(class_id);
            if (!classData) {
                return res.status(404).json({ success: false, message: 'Class not found.' });
            }
            
            // Check if teacher is assigned as class teacher
            if (classData.teacherId.toString() !== req.user.id) {
                return res.status(403).json({ 
                    success: false, 
                    message: 'Access denied. You are not the class teacher for this class.' 
                });
            }
        }

        // Validate student exists and is in the class
        const student = await Student.findOne({ _id: student_id, classId: class_id });
        if (!student) {
            return res.status(404).json({ 
                success: false, 
                message: 'Student not found or not enrolled in this class.' 
            });
        }

        // Check for existing comment (upsert by unique index)
        const existingComment = await ClassTeacherComment.findOne({
            student_id,
            class_id,
            term,
            session
        });

        if (existingComment) {
            existingComment.comment = comment;
            existingComment.teacher_id = finalTeacherId;
            await existingComment.save();
            await existingComment.populate(['student_id', 'class_id', 'teacher_id']);

            return res.json({
                success: true,
                message: 'Comment updated successfully',
                data: existingComment
            });
        }

        // Create new comment
        const newComment = new ClassTeacherComment({
            student_id,
            class_id,
            teacher_id: finalTeacherId,
            comment,
            term,
            session
        });

        await newComment.save();
        await newComment.populate(['student_id', 'class_id', 'teacher_id']);

        res.status(201).json({
            success: true,
            message: 'Comment created successfully',
            data: newComment
        });
    } catch (error) {
        console.error('[CLASS TEACHER COMMENTS] Error creating comment:', error);
        if (error.code === 11000) {
            return res.status(400).json({ 
                success: false, 
                message: 'Comment already exists for this student in this term and session.' 
            });
        }
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// PUT - Update class teacher comment
app.put('/class-teacher-comments/:id', authenticateToken, async (req, res) => {
    try {
        const comment = await ClassTeacherComment.findById(req.params.id);

        if (!comment) {
            return res.status(404).json({ success: false, message: 'Comment not found' });
        }

        // Teachers can only update their own comments
        if (req.user.role === 'teacher' && comment.teacher_id.toString() !== req.user.id) {
            return res.status(403).json({ success: false, message: 'You can only update your own comments.' });
        }

        const { comment: newComment, term, session } = req.body;

        if (newComment !== undefined) comment.comment = newComment;
        if (term !== undefined) comment.term = term;
        if (session !== undefined) comment.session = session;

        await comment.save();
        await comment.populate(['student_id', 'class_id', 'teacher_id']);

        res.json({
            success: true,
            message: 'Comment updated successfully',
            data: comment
        });
    } catch (error) {
        console.error('[CLASS TEACHER COMMENTS] Error updating comment:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// DELETE - Delete class teacher comment (soft delete)
app.delete('/class-teacher-comments/:id', authenticateToken, async (req, res) => {
    try {
        const comment = await ClassTeacherComment.findById(req.params.id);

        if (!comment) {
            return res.status(404).json({ success: false, message: 'Comment not found' });
        }

        // Teachers can only delete their own comments
        if (req.user.role === 'teacher') {
            if (comment.teacher_id.toString() !== req.user.id) {
                return res.status(403).json({ success: false, message: 'You can only delete your own comments.' });
            }
        }

        // Soft delete
        comment.isActive = false;
        await comment.save();

        res.json({ 
            success: true, 
            message: 'Comment deleted successfully' 
        });
    } catch (error) {
        console.error('[CLASS TEACHER COMMENTS] Error deleting comment:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// ===================================================================
// *** END OF CLASS TEACHER COMMENTS ROUTES ***
// ===================================================================

app.put('/students/:id', authenticateToken, async (req, res) => {
    try {
        const { firstName, lastName, admissionNumber, classId, gender } = req.body;

               const student = await Student.findOne({ _id: req.params.id, isDeleted: { $ne: true } });
        if (!student) {
            return res.status(404).json({
                success: false,
                message: 'Student not found'
            });
        }

        if (admissionNumber && admissionNumber !== student.admissionNumber) {
            const existingStudent = await Student.findOne({
                admissionNumber: admissionNumber,
                _id: { $ne: req.params.id }
            });
            if (existingStudent) {
                return res.status(400).json({
                    success: false,
                    message: 'Admission number already exists'
                });
            }
        }

        let oldClassId = student.classId;
        let newClassId = classId;

        const updatedStudent = await Student.findByIdAndUpdate(
            req.params.id,
            { firstName, lastName, admissionNumber, classId, gender },
            { new: true, runValidators: true }
        ).populate('classId');

        if (oldClassId && oldClassId.toString() !== newClassId?.toString()) {
            await Class.findByIdAndUpdate(oldClassId, { $pull: { students: req.params.id } });

            if (newClassId) {
                await Class.findByIdAndUpdate(newClassId, { $push: { students: req.params.id } });
            }
        }

        res.json({
            success: true,
            message: 'Student updated successfully',
            data: updatedStudent
        });
    } catch (error) {
        console.error('Error updating student:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

// ===================================================================
// *** SOFT DELETE STUDENT (Move to Recycle Bin) ***
// ===================================================================
app.delete('/students/:id', authenticateToken, async (req, res) => {
    try {
        const student = await Student.findById(req.params.id);
        if (!student || student.isDeleted) {
            return res.status(404).json({ success: false, message: 'Student not found or already in recycle bin.' });
        }

        const studentId = req.params.id;

        // Soft delete the student
        student.isDeleted = true;
        await student.save();

        // Hide all associated data concurrently
        await Promise.all([
            // Remove from class list visually
            student.classId 
                ? Class.findByIdAndUpdate(student.classId, { $pull: { students: studentId } }) 
                : Promise.resolve(),
            
            // Hide Continuous Assessments (Scores)
            ContinuousAssessment.updateMany({ studentId: studentId }, { $set: { isActive: false } }),
            
            // Hide Teacher Comments (already uses isActive schema)
            TeacherComment.updateMany({ studentId: studentId }, { $set: { isActive: false } }),
            
            // Hide Class Teacher Comments (already uses isActive schema)
            ClassTeacherComment.updateMany({ student_id: studentId }, { $set: { isActive: false } }),
            
            // Hide Principal Comments
            PrincipalComment.updateMany({ studentId: studentId }, { $set: { isActive: false } }),
            
            // Hide Attendance Records
            Attendance.updateMany({ student_id: studentId }, { $set: { isActive: false } }),
            
            // Hide Student Submissions
            StudentSubmission.updateMany({ studentId: studentId }, { $set: { isActive: false } })
        ]);

        console.log(`[RECYCLE BIN] Student ${student.firstName} ${student.lastName} moved to recycle bin.`);

        res.json({ 
            success: true, 
            message: `Student "${student.firstName} ${student.lastName}" moved to Recycle Bin. All records have been hidden.` 
        });
    } catch (error) {
        console.error('[RECYCLE BIN] Error:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// ===================================================================
// *** RECYCLE BIN ROUTES ***
// ===================================================================

// GET - View all deleted students
app.get('/students/recycle-bin', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        const deletedStudents = await Student.find({ isDeleted: true }).populate('classId', 'name level section');
        
        res.json({ success: true, data: deletedStudents });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// PATCH - Restore a student from recycle bin
app.patch('/students/recycle-bin/:id/restore', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        const student = await Student.findById(req.params.id);
        if (!student || !student.isDeleted) {
            return res.status(404).json({ success: false, message: 'Student not found in recycle bin.' });
        }

        const studentId = req.params.id;

        // Restore student
        student.isDeleted = false;
        await student.save();

        // Restore all associated data
        await Promise.all([
            // Re-add to class if they still have a classId
            student.classId 
                ? Class.findByIdAndUpdate(student.classId, { $addToSet: { students: studentId } }) 
                : Promise.resolve(),
            
            ContinuousAssessment.updateMany({ studentId: studentId }, { $set: { isActive: true } }),
            TeacherComment.updateMany({ studentId: studentId }, { $set: { isActive: true } }),
            ClassTeacherComment.updateMany({ student_id: studentId }, { $set: { isActive: true } }),
            PrincipalComment.updateMany({ studentId: studentId }, { $set: { isActive: true } }),
            Attendance.updateMany({ student_id: studentId }, { $set: { isActive: true } }),
            StudentSubmission.updateMany({ studentId: studentId }, { $set: { isActive: true } })
        ]);

        console.log(`[RECYCLE BIN] Student ${student.firstName} ${student.lastName} restored successfully.`);

        res.json({ 
            success: true, 
            message: `Student "${student.firstName} ${student.lastName}" and all associated records have been restored.` 
        });
    } catch (error) {
        console.error('[RECYCLE BIN RESTORE] Error:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// DELETE - Permanently delete student and ALL their data forever
app.delete('/students/recycle-bin/:id/permanent', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        const student = await Student.findById(req.params.id);
        if (!student) {
            return res.status(404).json({ success: false, message: 'Student not found.' });
        }

        const studentId = req.params.id;

        // Permanently delete from ALL collections
        await Promise.all([
            student.classId 
                ? Class.findByIdAndUpdate(student.classId, { $pull: { students: studentId } }) 
                : Promise.resolve(),
            
            ContinuousAssessment.deleteMany({ studentId: studentId }),
            TeacherComment.deleteMany({ studentId: studentId }),
            ClassTeacherComment.deleteMany({ student_id: studentId }),
            PrincipalComment.deleteMany({ studentId: studentId }),
            Attendance.deleteMany({ student_id: studentId }),
            StudentSubmission.deleteMany({ studentId: studentId })
        ]);

        // Finally, delete the student document itself
        await Student.findByIdAndDelete(studentId);

        console.log(`[PERM DELETE] Student ${student.firstName} ${student.lastName} permanently destroyed.`);

        res.json({ 
            success: true, 
            message: `Student "${student.firstName} ${student.lastName}" has been permanently deleted from the system.` 
        });
    } catch (error) {
        console.error('[PERM DELETE] Error:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// ===================================================================
// *** TEACHER ASSIGNMENT ROUTES ***
// ===================================================================

// GET all assignments (with filtering and role-based access)
app.get('/teacher-assignments', authenticateToken, async (req, res) => {
    try {
        const query = { isActive: true };
        
        if (req.user.role === 'teacher') {
            query.teacher_id = req.user.id;
        } else if (!['admin'].includes(req.user.role)) {
            return res.status(403).json({ success: false, message: 'Access denied.' });
        }

        // Support both naming conventions for query filters
        if (req.query.teacherId || req.query.teacher_id) query.teacher_id = req.query.teacherId || req.query.teacher_id;
        if (req.query.classId || req.query.class_id) query.class_id = req.query.classId || req.query.class_id;
        if (req.query.subjectId || req.query.subject_id) query.subject_id = req.query.subjectId || req.query.subject_id;

        const assignments = await TeacherAssignment.find(query)
            .populate('teacher_id', 'firstName lastName email username')
            .populate('class_id', 'name level section')
            .populate('subject_id', 'name code')
            .sort({ createdAt: -1 });

        const formattedAssignments = await Promise.all(assignments.map(async (assignment) => {
            const questionCount = await Question.countDocuments({
                teacherId: assignment.teacher_id,
                subjectId: assignment.subject_id,
                classId: assignment.class_id
            });

            const testCount = await Test.countDocuments({
                classId: assignment.class_id,
                subjectId: assignment.subject_id,
                createdBy: assignment.teacher_id,
                isActive: true
            });

            return {
                id: assignment._id,
                teacher_id: assignment.teacher_id,
                teacherId: assignment.teacher_id, // Support both naming conventions
                teacher_name: assignment.teacher_id 
                    ? `${assignment.teacher_id.firstName} ${assignment.teacher_id.lastName}` 
                    : 'Unknown',
                teacher_email: assignment.teacher_id ? assignment.teacher_id.email : '',
                teacher_username: assignment.teacher_id ? assignment.teacher_id.username : '',
                class_id: assignment.class_id,
                classId: assignment.class_id, // Support both naming conventions
                class_name: assignment.class_id 
                    ? `${assignment.class_id.name} ${assignment.class_id.section || ''}`.trim() 
                    : 'Unknown',
                class_level: assignment.class_id ? assignment.class_id.level : '',
                subject_id: assignment.subject_id,
                subjectId: assignment.subject_id, // Support both naming conventions
                subject_name: assignment.subject_id ? assignment.subject_id.name : 'Unknown',
                subject_code: assignment.subject_id ? assignment.subject_id.code : '',
                question_count: questionCount,
                test_count: testCount,
                is_active: assignment.isActive,
                created_at: assignment.createdAt,
                updated_at: assignment.updatedAt
            };
        }));

        res.json({ success: true, data: formattedAssignments });
    } catch (error) {
        console.error('[TEACHER ASSIGNMENTS] Error:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// GET assignment count
app.get('/teacher-assignments/count', authenticateToken, async (req, res) => {
    try {
        const query = { isActive: true };
        
        if (req.user.role === 'teacher') {
            query.teacher_id = req.user.id;
        } else if (!['admin'].includes(req.user.role)) {
            return res.status(403).json({ success: false, message: 'Access denied.' });
        }

        // Support both naming conventions
        if (req.query.classId || req.query.class_id) query.class_id = req.query.classId || req.query.class_id;
        if (req.query.subjectId || req.query.subject_id) query.subject_id = req.query.subjectId || req.query.subject_id;
        if (req.query.teacherId || req.query.teacher_id) query.teacher_id = req.query.teacherId || req.query.teacher_id;

        const count = await TeacherAssignment.countDocuments(query);
        res.json({ success: true, count });
    } catch (error) {
        console.error('[TEACHER ASSIGNMENTS] Error:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// GET single assignment by ID
app.get('/teacher-assignments/:id', authenticateToken, async (req, res) => {
    try {
        const assignment = await TeacherAssignment.findById(req.params.id)
            .populate('teacher_id', 'firstName lastName email username phone qualification experience')
            .populate('class_id', 'name level section session capacity')
            .populate('subject_id', 'name code classLevel description');

        if (!assignment) {
            return res.status(404).json({ success: false, message: 'Assignment not found.' });
        }

        if (req.user.role === 'teacher' && assignment.teacher_id._id.toString() !== req.user.id) {
            return res.status(403).json({ success: false, message: 'Access denied.' });
        }

        const questionCount = await Question.countDocuments({
            teacherId: assignment.teacher_id,
            subjectId: assignment.subject_id,
            classId: assignment.class_id
        });

        const testCount = await Test.countDocuments({
            classId: assignment.class_id,
            subjectId: assignment.subject_id,
            createdBy: assignment.teacher_id,
            isActive: true
        });

        const formattedAssignment = {
            id: assignment._id,
            teacher_id: assignment.teacher_id,
            teacherId: assignment.teacher_id, // Support both
            teacher_name: assignment.teacher_id 
                ? `${assignment.teacher_id.firstName} ${assignment.teacher_id.lastName}` 
                : 'Unknown',
            teacher_email: assignment.teacher_id ? assignment.teacher_id.email : '',
            teacher_username: assignment.teacher_id ? assignment.teacher_id.username : '',
            teacher_phone: assignment.teacher_id ? assignment.teacher_id.phone : '',
            teacher_qualification: assignment.teacher_id ? assignment.teacher_id.qualification : '',
            teacher_experience: assignment.teacher_id ? assignment.teacher_id.experience : 0,
            class_id: assignment.class_id,
            classId: assignment.class_id, // Support both
            class_name: assignment.class_id 
                ? `${assignment.class_id.name} ${assignment.class_id.section || ''}`.trim() 
                : 'Unknown',
            class_level: assignment.class_id ? assignment.class_id.level : '',
            class_session: assignment.class_id ? assignment.class_id.session : '',
            class_capacity: assignment.class_id ? assignment.class_id.capacity : 0,
            subject_id: assignment.subject_id,
            subjectId: assignment.subject_id, // Support both
            subject_name: assignment.subject_id ? assignment.subject_id.name : 'Unknown',
            subject_code: assignment.subject_id ? assignment.subject_id.code : '',
            subject_description: assignment.subject_id ? assignment.subject_id.description : '',
            question_count: questionCount,
            test_count: testCount,
            is_active: assignment.isActive,
            created_at: assignment.createdAt,
            updated_at: assignment.updatedAt
        };

        res.json({ success: true, data: formattedAssignment });
    } catch (error) {
        console.error('[TEACHER ASSIGNMENTS] Error:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// GET assignments by teacher ID
app.get('/teacher-assignments/teacher/:teacherId', authenticateToken, async (req, res) => {
    try {
        if (req.user.role === 'teacher' && req.user.id !== req.params.teacherId) {
            return res.status(403).json({ success: false, message: 'Access denied.' });
        }

        if (!mongoose.Types.ObjectId.isValid(req.params.teacherId)) {
            return res.status(400).json({ success: false, message: 'Invalid teacher ID format.' });
        }

        const assignments = await TeacherAssignment.find({
            teacher_id: req.params.teacherId,
            isActive: true
        })
            .populate('teacher_id', 'firstName lastName email username')
            .populate('class_id', 'name level section')
            .populate('subject_id', 'name code')
            .sort({ createdAt: -1 });

        const formattedAssignments = await Promise.all(assignments.map(async (assignment) => {
            const questionCount = await Question.countDocuments({
                teacherId: assignment.teacher_id,
                subjectId: assignment.subject_id,
                classId: assignment.class_id
            });

            const testCount = await Test.countDocuments({
                classId: assignment.class_id,
                subjectId: assignment.subject_id,
                createdBy: assignment.teacher_id,
                isActive: true
            });

            return {
                id: assignment._id,
                teacher_id: assignment.teacher_id,
                teacherId: assignment.teacher_id,
                teacher_name: assignment.teacher_id 
                    ? `${assignment.teacher_id.firstName} ${assignment.teacher_id.lastName}` 
                    : 'Unknown',
                class_id: assignment.class_id,
                classId: assignment.class_id,
                class_name: assignment.class_id 
                    ? `${assignment.class_id.name} ${assignment.class_id.section || ''}`.trim() 
                    : 'Unknown',
                class_level: assignment.class_id ? assignment.class_id.level : '',
                subject_id: assignment.subject_id,
                subjectId: assignment.subject_id,
                subject_name: assignment.subject_id ? assignment.subject_id.name : 'Unknown',
                subject_code: assignment.subject_id ? assignment.subject_id.code : '',
                question_count: questionCount,
                test_count: testCount,
                created_at: assignment.createdAt
            };
        }));

        res.json({ success: true, data: formattedAssignments });
    } catch (error) {
        console.error('[TEACHER ASSIGNMENTS] Error:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// GET assignments by class ID
app.get('/teacher-assignments/class/:classId', authenticateToken, async (req, res) => {
    try {
        if (!['admin', 'teacher'].includes(req.user.role)) {
            return res.status(403).json({ success: false, message: 'Access denied.' });
        }

        if (!mongoose.Types.ObjectId.isValid(req.params.classId)) {
            return res.status(400).json({ success: false, message: 'Invalid class ID format.' });
        }

        const assignments = await TeacherAssignment.find({
            class_id: req.params.classId,
            isActive: true
        })
            .populate('teacher_id', 'firstName lastName email username phone')
            .populate('class_id', 'name level section')
            .populate('subject_id', 'name code')
            .sort({ createdAt: -1 });

        const formattedAssignments = await Promise.all(assignments.map(async (assignment) => {
            const questionCount = await Question.countDocuments({
                teacherId: assignment.teacher_id,
                subjectId: assignment.subject_id,
                classId: assignment.class_id
            });

            return {
                id: assignment._id,
                teacher_id: assignment.teacher_id,
                teacherId: assignment.teacher_id,
                teacher_name: assignment.teacher_id 
                    ? `${assignment.teacher_id.firstName} ${assignment.teacher_id.lastName}` 
                    : 'Unknown',
                teacher_email: assignment.teacher_id ? assignment.teacher_id.email : '',
                teacher_phone: assignment.teacher_id ? assignment.teacher_id.phone : '',
                class_id: assignment.class_id,
                classId: assignment.class_id,
                class_name: assignment.class_id 
                    ? `${assignment.class_id.name} ${assignment.class_id.section || ''}`.trim() 
                    : 'Unknown',
                subject_id: assignment.subject_id,
                subjectId: assignment.subject_id,
                subject_name: assignment.subject_id ? assignment.subject_id.name : 'Unknown',
                subject_code: assignment.subject_id ? assignment.subject_id.code : '',
                question_count: questionCount,
                created_at: assignment.createdAt
            };
        }));

        res.json({ success: true, data: formattedAssignments });
    } catch (error) {
        console.error('[TEACHER ASSIGNMENTS] Error:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// POST create assignment - FIXED to accept both naming conventions
app.post('/teacher-assignments', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        // Support both naming conventions (snake_case and camelCase)
        const teacher_id = req.body.teacher_id || req.body.teacherId;
        const class_id = req.body.class_id || req.body.classId;
        const subject_id = req.body.subject_id || req.body.subjectId;

        if (!teacher_id || !class_id || !subject_id) {
            console.log('[TEACHER ASSIGNMENTS] Request body:', JSON.stringify(req.body, null, 2));
            return res.status(400).json({ 
                success: false, 
                message: 'Teacher, Class, and Subject are required.',
                received: {
                    teacher_id: req.body.teacher_id,
                    teacherId: req.body.teacherId,
                    class_id: req.body.class_id,
                    classId: req.body.classId,
                    subject_id: req.body.subject_id,
                    subjectId: req.body.subjectId
                }
            });
        }

        // Validate ObjectIds
        if (!mongoose.Types.ObjectId.isValid(teacher_id)) {
            return res.status(400).json({ success: false, message: 'Invalid teacher ID format.' });
        }
        if (!mongoose.Types.ObjectId.isValid(class_id)) {
            return res.status(400).json({ success: false, message: 'Invalid class ID format.' });
        }
        if (!mongoose.Types.ObjectId.isValid(subject_id)) {
            return res.status(400).json({ success: false, message: 'Invalid subject ID format.' });
        }

        const [teacherExists, classExists, subjectExists] = await Promise.all([
            Teacher.findById(teacher_id),
            Class.findById(class_id),
            Subject.findById(subject_id)
        ]);

        if (!teacherExists) return res.status(404).json({ success: false, message: 'Teacher not found.' });
        if (!classExists) return res.status(404).json({ success: false, message: 'Class not found.' });
        if (!subjectExists) return res.status(404).json({ success: false, message: 'Subject not found.' });

        if (!classExists.isActive) {
            return res.status(400).json({ success: false, message: 'Cannot assign to an inactive class.' });
        }

        const assignment = new TeacherAssignment({ teacher_id, class_id, subject_id });
        await assignment.save();

        await assignment.populate('teacher_id', 'firstName lastName email username');
        await assignment.populate('class_id', 'name level section');
        await assignment.populate('subject_id', 'name code');

        res.status(201).json({
            success: true,
            message: 'Assignment created successfully',
            data: {
                id: assignment._id,
                teacher_id: assignment.teacher_id,
                teacherId: assignment.teacher_id,
                teacher_name: `${assignment.teacher_id.firstName} ${assignment.teacher_id.lastName}`,
                class_id: assignment.class_id,
                classId: assignment.class_id,
                class_name: `${assignment.class_id.name} ${assignment.class_id.section || ''}`.trim(),
                subject_id: assignment.subject_id,
                subjectId: assignment.subject_id,
                subject_name: assignment.subject_id.name,
                is_active: assignment.isActive,
                created_at: assignment.createdAt
            }
        });
    } catch (error) {
        console.error('[TEACHER ASSIGNMENTS] Error creating:', error);
        
        if (error.code === 11000) {
            return res.status(409).json({ 
                success: false, 
                message: 'This teacher is already assigned to this class and subject.' 
            });
        }
        
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// PUT update assignment - FIXED to accept both naming conventions
app.put('/teacher-assignments/:id', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ success: false, message: 'Invalid assignment ID format.' });
        }

        const assignment = await TeacherAssignment.findById(req.params.id);
        if (!assignment) {
            return res.status(404).json({ success: false, message: 'Assignment not found.' });
        }

        // Support both naming conventions
        const teacher_id = req.body.teacher_id !== undefined ? (req.body.teacher_id || req.body.teacherId) : undefined;
        const class_id = req.body.class_id !== undefined ? (req.body.class_id || req.body.classId) : undefined;
        const subject_id = req.body.subject_id !== undefined ? (req.body.subject_id || req.body.subjectId) : undefined;
        const isActive = req.body.isActive !== undefined ? req.body.isActive : (req.body.is_active !== undefined ? req.body.is_active : undefined);

        // Validate ObjectIds if provided
        if (teacher_id && !mongoose.Types.ObjectId.isValid(teacher_id)) {
            return res.status(400).json({ success: false, message: 'Invalid teacher ID format.' });
        }
        if (class_id && !mongoose.Types.ObjectId.isValid(class_id)) {
            return res.status(400).json({ success: false, message: 'Invalid class ID format.' });
        }
        if (subject_id && !mongoose.Types.ObjectId.isValid(subject_id)) {
            return res.status(400).json({ success: false, message: 'Invalid subject ID format.' });
        }

        // Validate new references if they're being changed
        if (teacher_id && teacher_id !== assignment.teacher_id.toString()) {
            const teacherExists = await Teacher.findById(teacher_id);
            if (!teacherExists) return res.status(404).json({ success: false, message: 'Teacher not found.' });
        }

        if (class_id && class_id !== assignment.class_id.toString()) {
            const classExists = await Class.findById(class_id);
            if (!classExists) return res.status(404).json({ success: false, message: 'Class not found.' });
            if (!classExists.isActive) {
                return res.status(400).json({ success: false, message: 'Cannot assign to an inactive class.' });
            }
        }

        if (subject_id && subject_id !== assignment.subject_id.toString()) {
            const subjectExists = await Subject.findById(subject_id);
            if (!subjectExists) return res.status(404).json({ success: false, message: 'Subject not found.' });
        }

        // Update only provided fields
        if (teacher_id) assignment.teacher_id = teacher_id;
        if (class_id) assignment.class_id = class_id;
        if (subject_id) assignment.subject_id = subject_id;
        if (typeof isActive === 'boolean') assignment.isActive = isActive;
        
        await assignment.save();

        await assignment.populate('teacher_id', 'firstName lastName email username');
        await assignment.populate('class_id', 'name level section');
        await assignment.populate('subject_id', 'name code');

        res.json({
            success: true,
            message: 'Assignment updated successfully',
            data: {
                id: assignment._id,
                teacher_id: assignment.teacher_id,
                teacherId: assignment.teacher_id,
                teacher_name: `${assignment.teacher_id.firstName} ${assignment.teacher_id.lastName}`,
                class_id: assignment.class_id,
                classId: assignment.class_id,
                class_name: `${assignment.class_id.name} ${assignment.class_id.section || ''}`.trim(),
                subject_id: assignment.subject_id,
                subjectId: assignment.subject_id,
                subject_name: assignment.subject_id.name,
                is_active: assignment.isActive,
                updated_at: assignment.updatedAt
            }
        });
    } catch (error) {
        console.error('[TEACHER ASSIGNMENTS] Error updating:', error);
        
        if (error.code === 11000) {
            return res.status(409).json({ 
                success: false, 
                message: 'This teacher is already assigned to this class and subject.' 
            });
        }
        
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// DELETE assignment (soft delete)
app.delete('/teacher-assignments/:id', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ success: false, message: 'Invalid assignment ID format.' });
        }

        const assignment = await TeacherAssignment.findById(req.params.id);
        if (!assignment) {
            return res.status(404).json({ success: false, message: 'Assignment not found.' });
        }

        assignment.isActive = false;
        await assignment.save();

        res.json({
            success: true,
            message: 'Assignment deleted successfully'
        });
    } catch (error) {
        console.error('[TEACHER ASSIGNMENTS] Error deleting:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// DELETE assignment (permanent - admin only)
app.delete('/teacher-assignments/:id/permanent', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ success: false, message: 'Invalid assignment ID format.' });
        }

        const assignment = await TeacherAssignment.findById(req.params.id);
        if (!assignment) {
            return res.status(404).json({ success: false, message: 'Assignment not found.' });
        }

        await TeacherAssignment.findByIdAndDelete(req.params.id);

        res.json({
            success: true,
            message: 'Assignment permanently deleted successfully'
        });
    } catch (error) {
        console.error('[TEACHER ASSIGNMENTS] Error permanently deleting:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// POST bulk create assignments - FIXED to accept both naming conventions
app.post('/teacher-assignments/bulk', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        let { assignments } = req.body;

        if (!assignments || !Array.isArray(assignments) || assignments.length === 0) {
            return res.status(400).json({ 
                success: false, 
                message: 'Assignments array is required and must not be empty.' 
            });
        }

        // Normalize field names to snake_case for processing
        assignments = assignments.map(a => ({
            teacher_id: a.teacher_id || a.teacherId,
            class_id: a.class_id || a.classId,
            subject_id: a.subject_id || a.subjectId
        }));

        const validationErrors = [];
        for (let i = 0; i < assignments.length; i++) {
            const { teacher_id, class_id, subject_id } = assignments[i];
            
            if (!teacher_id || !class_id || !subject_id) {
                validationErrors.push({ index: i, message: 'Teacher, Class, and Subject are required.' });
            }
            
            if (teacher_id && !mongoose.Types.ObjectId.isValid(teacher_id)) {
                validationErrors.push({ index: i, message: 'Invalid teacher ID format.' });
            }
            if (class_id && !mongoose.Types.ObjectId.isValid(class_id)) {
                validationErrors.push({ index: i, message: 'Invalid class ID format.' });
            }
            if (subject_id && !mongoose.Types.ObjectId.isValid(subject_id)) {
                validationErrors.push({ index: i, message: 'Invalid subject ID format.' });
            }
        }

        if (validationErrors.length > 0) {
            return res.status(400).json({ 
                success: false, 
                message: 'Validation errors', 
                errors: validationErrors 
            });
        }

        const teacherIds = [...new Set(assignments.map(a => a.teacher_id))];
        const classIds = [...new Set(assignments.map(a => a.class_id))];
        const subjectIds = [...new Set(assignments.map(a => a.subject_id))];

        const [teachers, classes, subjects] = await Promise.all([
            Teacher.find({ _id: { $in: teacherIds } }),
            Class.find({ _id: { $in: classIds }, isActive: true }),
            Subject.find({ _id: { $in: subjectIds } })
        ]);

        const teacherMap = new Map(teachers.map(t => [t._id.toString(), t]));
        const classMap = new Map(classes.map(c => [c._id.toString(), c]));
        const subjectMap = new Map(subjects.map(s => [s._id.toString(), s]));

        const notFoundErrors = [];
        for (let i = 0; i < assignments.length; i++) {
            const { teacher_id, class_id, subject_id } = assignments[i];
            
            if (!teacherMap.has(teacher_id)) {
                notFoundErrors.push({ index: i, message: 'Teacher not found.' });
            }
            if (!classMap.has(class_id)) {
                notFoundErrors.push({ index: i, message: 'Class not found or inactive.' });
            }
            if (!subjectMap.has(subject_id)) {
                notFoundErrors.push({ index: i, message: 'Subject not found.' });
            }
        }

        if (notFoundErrors.length > 0) {
            return res.status(400).json({ 
                success: false, 
                message: 'Reference errors', 
                errors: notFoundErrors 
            });
        }

        const createdAssignments = [];
        const duplicateErrors = [];

        for (const assignmentData of assignments) {
            try {
                const assignment = new TeacherAssignment(assignmentData);
                await assignment.save();
                createdAssignments.push(assignment);
            } catch (error) {
                if (error.code === 11000) {
                    duplicateErrors.push({
                        teacher_id: assignmentData.teacher_id,
                        class_id: assignmentData.class_id,
                        subject_id: assignmentData.subject_id,
                        message: 'This teacher is already assigned to this class and subject.'
                    });
                } else {
                    throw error;
                }
            }
        }

        res.status(201).json({
            success: true,
            message: `Created ${createdAssignments.length} assignments${duplicateErrors.length > 0 ? ` (${duplicateErrors.length} duplicates skipped)` : ''}`,
            data: {
                created: createdAssignments.length,
                duplicates: duplicateErrors.length,
                duplicateErrors: duplicateErrors.length > 0 ? duplicateErrors : undefined
            }
        });
    } catch (error) {
        console.error('[TEACHER ASSIGNMENTS] Error bulk creating:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// ===================================================================
// *** END OF TEACHER ASSIGNMENT ROUTES ***
// ===================================================================
// ===================================================================
// *** QUESTION SET ROUTES ***
// ===================================================================

app.get('/question-sets', authenticateToken, isTeacherOrAdmin, async (req, res) => {
    try {
        const { classId, subjectId } = req.query;
        const query = { isActive: true };

        if (classId) {
            query.classId = new mongoose.Types.ObjectId(classId);
        }
        if (subjectId) {
            query.subjectId = new mongoose.Types.ObjectId(subjectId);
        }

        // For teachers, only show question sets they have permission for
        if (req.user.role === 'teacher') {
            // Get teacher's active assignments
            const teacherAssignments = await TeacherAssignment.find({
                teacher_id: req.user.id,
                isActive: true
            });

            // Build array of class-subject combinations the teacher is assigned to
            const allowedCombinations = teacherAssignments.map(a => ({
                classId: a.class_id,
                subjectId: a.subject_id
            }));

            // Build OR conditions for assigned combinations
            const assignmentConditions = allowedCombinations.map(c => ({
                classId: c.classId,
                subjectId: c.subjectId
            }));

            // Query for question sets: created by teacher OR assigned to teacher's class-subject combinations
            const permissionQuery = {
                ...query,
                $or: [
                    { teacherId: req.user.id },
                    ...assignmentConditions
                ]
            };

            // If no assignments, only show created by teacher
            if (assignmentConditions.length === 0) {
                permissionQuery.$or = [{ teacherId: req.user.id }];
            }

            const questionSets = await QuestionSet.find(permissionQuery)
                .populate('classId', 'name')
                .populate('subjectId', 'name')
                .populate('teacherId', 'firstName lastName')
                .sort({ createdAt: -1 });

            return res.json({
                success: true,
                data: questionSets
            });
        }

        // Admin sees all question sets
        const questionSets = await QuestionSet.find(query)
            .populate('classId', 'name')
            .populate('subjectId', 'name')
            .populate('teacherId', 'firstName lastName')
            .sort({ createdAt: -1 });

        res.json({
            success: true,
            data: questionSets
        });
    } catch (error) {
        console.error('Error fetching question sets:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

app.post('/question-sets', authenticateToken, isTeacherOrAdmin, async (req, res) => {
    try {
        const { title, classId, subjectId, questions, teacherId } = req.body;

        if (!title || !classId || !subjectId || !questions || questions.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'Title, class, subject, and at least one question are required'
            });
        }

        let teacherIdToAssign;
        if (req.user.role === 'teacher') {
            // Check if teacher has permission for this class-subject combination
            const hasAssignment = await TeacherAssignment.findOne({
                teacher_id: req.user.id,
                class_id: classId,
                subject_id: subjectId,
                isActive: true
            });

            if (!hasAssignment) {
                return res.status(403).json({
                    success: false,
                    message: 'Access denied. You are not assigned to this class and subject combination.'
                });
            }
            teacherIdToAssign = req.user.id;
        } else if (req.user.role === 'admin') {
            teacherIdToAssign = teacherId || req.user.id;

            if (!teacherIdToAssign) {
                const systemTeacher = await Teacher.findOne();
                if (!systemTeacher) {
                    return res.status(400).json({
                        success: false,
                        message: 'No teacher found in the system'
                    });
                }
                teacherIdToAssign = systemTeacher._id;
            }
        } else {
            return res.status(403).json({
                success: false,
                message: 'Unauthorized'
            });
        }

        if (!mongoose.Types.ObjectId.isValid(teacherIdToAssign)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid teacher ID'
            });
        }

        const questionSet = new QuestionSet({
            title,
            classId,
            subjectId,
            questions,
            teacherId: teacherIdToAssign
        });

        await questionSet.save();
        await questionSet.populate(['classId', 'subjectId', 'teacherId']);

        res.status(201).json({
            success: true,
            data: questionSet
        });
    } catch (error) {
        console.error('Error creating question set:', error);
        res.status(500).json({
            success: false,
            message: error.message || 'Internal server error'
        });
    }
});

app.put('/question-sets/:id', authenticateToken, isTeacherOrAdmin, async (req, res) => {
    try {
        const questionSet = await QuestionSet.findById(req.params.id);
        if (!questionSet) {
            return res.status(404).json({ success: false, message: 'Question set not found' });
        }

        // Permission check for teachers
        if (req.user.role === 'teacher') {
            // Check if teacher is the creator
            const isCreator = questionSet.teacherId.toString() === req.user.id;

            // Check if teacher has assignment for this question set's class and subject
            const hasAssignment = await TeacherAssignment.findOne({
                teacher_id: req.user.id,
                class_id: questionSet.classId,
                subject_id: questionSet.subjectId,
                isActive: true
            });

            if (!isCreator && !hasAssignment) {
                return res.status(403).json({
                    success: false,
                    message: 'Access denied. You are not authorized to update this question set. You must be the creator or have an active assignment for this class and subject.'
                });
            }
        }

        const { title, classId, subjectId, questions } = req.body;

        // If teacher is changing classId or subjectId, verify they have permission for the new combination
        if (req.user.role === 'teacher' && (classId || subjectId)) {
            const newClassId = classId || questionSet.classId;
            const newSubjectId = subjectId || questionSet.subjectId;

            // Check if changing to a different class or subject
            const isChangingClass = classId && classId.toString() !== questionSet.classId.toString();
            const isChangingSubject = subjectId && subjectId.toString() !== questionSet.subjectId.toString();

            if (isChangingClass || isChangingSubject) {
                const hasNewAssignment = await TeacherAssignment.findOne({
                    teacher_id: req.user.id,
                    class_id: newClassId,
                    subject_id: newSubjectId,
                    isActive: true
                });

                const isNewCreator = questionSet.teacherId.toString() === req.user.id;

                if (!isNewCreator && !hasNewAssignment) {
                    return res.status(403).json({
                        success: false,
                        message: 'Access denied. You are not authorized to assign this question set to the specified class and subject combination.'
                    });
                }
            }
        }

        const updateData = {};
        if (title !== undefined) updateData.title = title;
        if (classId !== undefined) updateData.classId = classId;
        if (subjectId !== undefined) updateData.subjectId = subjectId;
        if (questions !== undefined) updateData.questions = questions;

        const updatedQuestionSet = await QuestionSet.findByIdAndUpdate(
            req.params.id,
            updateData,
            { new: true, runValidators: true }
        ).populate(['classId', 'subjectId', 'teacherId']);

        res.json({
            success: true,
            message: 'Question set updated successfully',
            data: updatedQuestionSet
        });
    } catch (error) {
        console.error('Error updating question set:', error);
        res.status(500).json({
            success: false,
            message: error.message || 'Internal server error'
        });
    }
});

app.delete('/question-sets/:id', authenticateToken, isTeacherOrAdmin, async (req, res) => {
    try {
        const questionSet = await QuestionSet.findById(req.params.id);
        if (!questionSet) {
            return res.status(404).json({ success: false, message: 'Question set not found' });
        }

        // Permission check for teachers
        if (req.user.role === 'teacher') {
            // Check if teacher is the creator
            const isCreator = questionSet.teacherId.toString() === req.user.id;

            // Check if teacher has assignment for this question set's class and subject
            const hasAssignment = await TeacherAssignment.findOne({
                teacher_id: req.user.id,
                class_id: questionSet.classId,
                subject_id: questionSet.subjectId,
                isActive: true
            });

            if (!isCreator && !hasAssignment) {
                return res.status(403).json({
                    success: false,
                    message: 'Access denied. You are not authorized to delete this question set. You must be the creator or have an active assignment for this class and subject.'
                });
            }
        }

        await QuestionSet.findByIdAndDelete(req.params.id);
        res.json({
            success: true,
            message: 'Question set deleted successfully'
        });
    } catch (error) {
        console.error('Error deleting question set:', error);
        res.status(500).json({
            success: false,
            message: error.message || 'Internal server error'
        });
    }
});

// ===================================================================
// *** STUDENT SUBMISSION ROUTES ***
// ===================================================================

app.get('/student-submissions', authenticateToken, async (req, res) => {
    try {
        const submissions = await StudentSubmission.find()
            .populate('classId', 'name')
            .populate('subjectId', 'name')
            .populate('studentId', 'firstName lastName');
        res.json({ success: true, data: submissions });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

app.post('/student-submissions', authenticateToken, async (req, res) => {
    try {
        const submission = new StudentSubmission(req.body);
        await submission.save();
        res.status(201).json({ success: true, data: submission });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

app.put('/student-submissions/:id', authenticateToken, async (req, res) => {
    try {
        const submission = await StudentSubmission.findByIdAndUpdate(req.params.id, req.body, { new: true });

        if (!submission) {
            return res.status(404).json({
                success: false,
                message: 'Submission not found'
            });
        }

        res.json({ success: true, message: 'Submission updated successfully', data: submission });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// ===================================================================
// *** TEST ROUTES ***
// ===================================================================

app.post('/tests', authenticateToken, isTeacherOrAdmin, async (req, res) => {
    try {
        const { title, classId, subjectId, duration, startDate, endDate, passMark, instructions, questions } = req.body;

        // For teachers, verify they have assignment for this class-subject combination
        if (req.user.role === 'teacher') {
            const hasAssignment = await TeacherAssignment.findOne({
                teacher_id: req.user.id,
                class_id: classId,
                subject_id: subjectId,
                isActive: true
            });

            if (!hasAssignment) {
                return res.status(403).json({
                    success: false,
                    message: 'Access denied. You are not assigned to this class and subject combination.'
                });
            }
        }

        const testData = {
            title,
            classId,
            subjectId,
            duration,
            startDate,
            endDate,
            passMark,
            instructions,
            questions,
            createdBy: req.user.id
        };

        const test = new Test(testData);
        await test.save();

        await test.populate(['classId', 'subjectId', 'createdBy']);

        res.status(201).json({
            success: true,
            message: 'Test created successfully',
            data: test
        });
    } catch (error) {
        console.error('Error creating test:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

app.get('/tests', authenticateToken, async (req, res) => {
    try {
        const { classId, subjectId } = req.query;
        const query = { isActive: true };

        if (classId) query.classId = classId;
        if (subjectId) query.subjectId = subjectId;

        const tests = await Test.find(query)
            .populate('classId', 'name')
            .populate('subjectId', 'name')
            .populate('createdBy', 'firstName lastName')
            .sort({ createdAt: -1 });

        res.json({ success: true, data: tests });
    } catch (error) {
        console.error('Error fetching tests:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
});

app.get('/tests/all', authenticateToken, async (req, res) => {
    try {
        if (!['admin', 'teacher'].includes(req.user.role)) {
            return res.status(403).json({ success: false, message: 'Access denied. Admin or Teacher role required.' });
        }

        // For teachers, only show tests they have assignment for
        if (req.user.role === 'teacher') {
            const teacherAssignments = await TeacherAssignment.find({
                teacher_id: req.user.id,
                isActive: true
            });

            const allowedCombinations = teacherAssignments.map(a => ({
                classId: a.class_id,
                subjectId: a.subject_id
            }));

            const orConditions = allowedCombinations.map(c => ({
                classId: c.classId,
                subjectId: c.subjectId
            }));

            // Also include tests created by the teacher
            const query = {
                isActive: true,
                $or: [
                    { createdBy: req.user.id },
                    ...orConditions
                ]
            };

            // If no assignments, only show created by teacher
            if (orConditions.length === 0) {
                query.$or = [{ createdBy: req.user.id }];
            }

            const tests = await Test.find(query)
                .populate('classId', 'name')
                .populate('subjectId', 'name')
                .populate('createdBy', 'firstName lastName')
                .sort({ createdAt: -1 });

            return res.json({
                success: true,
                data: tests
            });
        }

        // Admin sees all tests
        const tests = await Test.find({})
            .populate('classId', 'name')
            .populate('subjectId', 'name')
            .sort({ createdAt: -1 });

        res.json({
            success: true,
            data: tests
        });
    } catch (error) {
        console.error('Error fetching all tests:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

app.get('/tests/teacher/:teacherId', authenticateToken, async (req, res) => {
    try {
        if (req.user.role === 'teacher' && req.user.id !== req.params.teacherId) {
            return res.status(403).json({ success: false, message: 'Not authorized to view these tests' });
        }

        // Get teacher's assignments
        const teacherAssignments = await TeacherAssignment.find({
            teacher_id: req.params.teacherId,
            isActive: true
        });

        const allowedCombinations = teacherAssignments.map(a => ({
            classId: a.class_id,
            subjectId: a.subject_id
        }));

        const orConditions = allowedCombinations.map(c => ({
            classId: c.classId,
            subjectId: c.subjectId
        }));

        // Query: created by teacher OR assigned to teacher's class-subject combinations
        const query = {
            isActive: true,
            $or: [
                { createdBy: req.params.teacherId },
                ...orConditions
            ]
        };

        // If no assignments, only show created by teacher
        if (orConditions.length === 0) {
            query.$or = [{ createdBy: req.params.teacherId }];
        }

        const tests = await Test.find(query)
            .populate('classId', 'name')
            .populate('subjectId', 'name')
            .sort({ createdAt: -1 });

        res.json({
            success: true,
            data: tests
        });
    } catch (error) {
        console.error('Error fetching tests:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

app.get('/tests/:id', authenticateToken, async (req, res) => {
    try {
        const test = await Test.findById(req.params.id)
            .populate('classId', 'name')
            .populate('subjectId', 'name')
            .populate('createdBy', 'firstName lastName');

        if (!test) {
            return res.status(404).json({
                success: false,
                message: 'Test not found'
            });
        }

        // For teachers, check if they have permission to view this test
        if (req.user.role === 'teacher') {
            const isAssigned = await TeacherAssignment.findOne({
                teacher_id: req.user.id,
                class_id: test.classId,
                subject_id: test.subjectId,
                isActive: true
            });

            const isCreator = test.createdBy && test.createdBy._id.toString() === req.user.id;

            if (!isAssigned && !isCreator) {
                return res.status(403).json({
                    success: false,
                    message: 'Access denied. You are not assigned to this class and subject.'
                });
            }
        }

        res.json({
            success: true,
            data: test
        });
    } catch (error) {
        console.error('Error fetching test:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

// ===================================================================
// *** EDIT TEST - Updated with TeacherAssignment Check ***
// ===================================================================
app.put('/tests/:id', authenticateToken, isTeacherOrAdmin, async (req, res) => {
    try {
        const test = await Test.findById(req.params.id);
        if (!test) {
            return res.status(404).json({ success: false, message: 'Test not found' });
        }

        // --- UPDATED TEACHER AUTHORIZATION LOGIC ---
        if (req.user.role === 'teacher') {
            // Check if test has valid class and subject
            if (!test.classId || !test.subjectId) {
                return res.status(400).json({
                    success: false,
                    message: 'Test is missing class or subject data. Cannot verify access.'
                });
            }

            // Check TeacherAssignment table
            const isAssigned = await TeacherAssignment.findOne({
                teacher_id: req.user.id,
                class_id: test.classId,
                subject_id: test.subjectId,
                isActive: true
            });

            // Fallback: Check if they are the original creator
            const isCreator = test.createdBy && test.createdBy.toString() === req.user.id;

            if (!isAssigned && !isCreator) {
                return res.status(403).json({
                    success: false,
                    message: 'Access denied. You are not assigned to this class and subject.'
                });
            }

            // If teacher is changing classId or subjectId, verify they have permission for the new combination
            if (req.body.classId || req.body.subjectId) {
                const newClassId = req.body.classId || test.classId;
                const newSubjectId = req.body.subjectId || test.subjectId;

                const isChangingClass = req.body.classId && req.body.classId.toString() !== test.classId.toString();
                const isChangingSubject = req.body.subjectId && req.body.subjectId.toString() !== test.subjectId.toString();

                if (isChangingClass || isChangingSubject) {
                    const hasNewAssignment = await TeacherAssignment.findOne({
                        teacher_id: req.user.id,
                        class_id: newClassId,
                        subject_id: newSubjectId,
                        isActive: true
                    });

                    if (!hasNewAssignment && !isCreator) {
                        return res.status(403).json({
                            success: false,
                            message: 'Access denied. You are not assigned to the new class and subject combination.'
                        });
                    }
                }
            }
        }

        const updatedTest = await Test.findByIdAndUpdate(
            req.params.id,
            req.body,
            { new: true, runValidators: true }
        ).populate(['classId', 'subjectId', 'createdBy']);

        res.json({
            success: true,
            message: 'Test updated successfully',
            data: updatedTest
        });
    } catch (error) {
        console.error('Error updating test:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

// ===================================================================
// *** DELETE TEST - Updated with TeacherAssignment Check ***
// ===================================================================
app.delete('/tests/:id', authenticateToken, isTeacherOrAdmin, async (req, res) => {
    try {
        const test = await Test.findById(req.params.id);
        if (!test) {
            return res.status(404).json({ success: false, message: 'Test not found' });
        }

        // --- UPDATED TEACHER AUTHORIZATION LOGIC ---
        if (req.user.role === 'teacher') {
            // Check if test has valid class and subject
            if (!test.classId || !test.subjectId) {
                return res.status(400).json({
                    success: false,
                    message: 'Test is missing class or subject data. Cannot verify access.'
                });
            }

            // Check TeacherAssignment table
            const isAssigned = await TeacherAssignment.findOne({
                teacher_id: req.user.id,
                class_id: test.classId,
                subject_id: test.subjectId,
                isActive: true
            });

            // Fallback: Check if they are the original creator
            const isCreator = test.createdBy && test.createdBy.toString() === req.user.id;

            if (!isAssigned && !isCreator) {
                return res.status(403).json({
                    success: false,
                    message: 'Access denied. You are not assigned to this class and subject.'
                });
            }
        }

        await Test.findByIdAndUpdate(req.params.id, { isActive: false });

        console.log(`[DELETE TEST] Test "${test.title}" has been deleted by user ${req.user.id}`);

        res.json({
            success: true,
            message: 'Test deleted successfully'
        });
    } catch (error) {
        console.error('Error deleting test:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

// ===================================================================
// *** PUBLISH RESULTS - Updated with TeacherAssignment Check ***
// ===================================================================
app.post('/tests/:testId/publish-results', authenticateToken, isTeacherOrAdmin, async (req, res) => {
    try {
        const testId = req.params.testId;
        console.log(`[PUBLISH RESULTS] Request to publish results for test ID: ${testId}`);

        const test = await Test.findById(testId)
            .populate('classId', 'name')
            .populate('subjectId', 'name');

        if (!test) {
            console.log(`[PUBLISH RESULTS] Test not found: ${testId}`);
            return res.status(404).json({
                success: false,
                message: 'Test not found'
            });
        }

        // --- UPDATED TEACHER AUTHORIZATION LOGIC ---
        if (req.user.role === 'teacher') {
            // Check if test has valid class and subject
            if (!test.classId || !test.subjectId) {
                return res.status(400).json({
                    success: false,
                    message: 'Test is missing class or subject data. Cannot verify access.'
                });
            }

            // Check TeacherAssignment table
            const isAssigned = await TeacherAssignment.findOne({
                teacher_id: req.user.id,
                class_id: test.classId._id,
                subject_id: test.subjectId._id,
                isActive: true
            });

            // Fallback: Check if they are the original creator
            const isCreator = test.createdBy && test.createdBy.toString() === req.user.id;

            if (!isAssigned && !isCreator) {
                return res.status(403).json({
                    success: false,
                    message: 'Access denied. You are not assigned to this class and subject.'
                });
            }
        }

        test.resultsPublished = true;
        test.publishedAt = new Date();
        await test.save();

        console.log(`[PUBLISH RESULTS] Results for test "${test.title}" have been published by user ${req.user.id}`);

        res.json({
            success: true,
            message: 'Test results have been published successfully. Students can now view their results.',
            data: {
                testId: test._id,
                testTitle: test.title,
                resultsPublished: test.resultsPublished,
                publishedAt: test.publishedAt
            }
        });
    } catch (error) {
        console.error('[PUBLISH RESULTS] Error publishing test results:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

// ===================================================================
// *** UNPUBLISH RESULTS - Updated with TeacherAssignment Check ***
// ===================================================================
app.post('/tests/:testId/unpublish-results', authenticateToken, isTeacherOrAdmin, async (req, res) => {
    try {
        const testId = req.params.testId;
        console.log(`[UNPUBLISH RESULTS] Request to unpublish results for test ID: ${testId}`);

        const test = await Test.findById(testId)
            .populate('classId', 'name')
            .populate('subjectId', 'name');

        if (!test) {
            console.log(`[UNPUBLISH RESULTS] Test not found: ${testId}`);
            return res.status(404).json({
                success: false,
                message: 'Test not found'
            });
        }

        // --- UPDATED TEACHER AUTHORIZATION LOGIC ---
        if (req.user.role === 'teacher') {
            // Check if test has valid class and subject
            if (!test.classId || !test.subjectId) {
                return res.status(400).json({
                    success: false,
                    message: 'Test is missing class or subject data. Cannot verify access.'
                });
            }

            // Check TeacherAssignment table
            const isAssigned = await TeacherAssignment.findOne({
                teacher_id: req.user.id,
                class_id: test.classId._id,
                subject_id: test.subjectId._id,
                isActive: true
            });

            // Fallback: Check if they are the original creator
            const isCreator = test.createdBy && test.createdBy.toString() === req.user.id;

            if (!isAssigned && !isCreator) {
                return res.status(403).json({
                    success: false,
                    message: 'Access denied. You are not assigned to this class and subject.'
                });
            }
        }

        test.resultsPublished = false;
        test.publishedAt = undefined;
        await test.save();

        console.log(`[UNPUBLISH RESULTS] Results for test "${test.title}" have been unpublished by user ${req.user.id}`);

        res.json({
            success: true,
            message: 'Test results have been unpublished successfully. Students can no longer view their results.',
            data: {
                testId: test._id,
                testTitle: test.title,
                resultsPublished: test.resultsPublished
            }
        });
    } catch (error) {
        console.error('[UNPUBLISH RESULTS] Error unpublishing test results:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

// ===================================================================
// *** STUDENT TEST ROUTES ***
// ===================================================================

app.get('/student/tests', authenticateToken, async (req, res) => {
    try {
        console.log(`[STUDENT TESTS] Request from user ID: ${req.user.id}, Role: ${req.user.role}`);

        if (req.user.role !== 'student') {
            console.log(`[STUDENT TESTS] Access denied for role: ${req.user.role}`);
            return res.status(403).json({ success: false, message: 'Access denied. Student role required.' });
        }

                const student = await Student.findOne({ _id: req.user.id, isDeleted: { $ne: true } });
        console.log(`[STUDENT TESTS] Found student:`, student ? student._id : 'null');

        if (!student) {
            console.log(`[STUDENT TESTS] Student not found for ID: ${req.user.id}`);
            return res.status(404).json({ success: false, message: 'Student not found' });
        }

        if (!student.classId) {
            console.log(`[STUDENT TESTS] Student ${student._id} is not assigned to a class.`);
            return res.status(404).json({ success: false, message: 'Student class not found' });
        }

        const now = new Date();
        const query = {
            classId: student.classId,
            isActive: true,
            startDate: { $lte: now },
            endDate: { $gte: now }
        };
        console.log(`[STUDENT TESTS] Querying for tests with:`, JSON.stringify(query, null, 2));

        const tests = await Test.find(query)
            .populate('classId', 'name')
            .populate('subjectId', 'name')
            .select('-questions')
            .sort({ startDate: 1 });

        const processedTests = tests.map(test => {
            const hasTakenTest = student.testResults.some(result => result.testId.toString() === test._id.toString());

            return {
                ...test.toObject(),
                hasTakenTest,
                canTake: !hasTakenTest
            };
        });

        console.log(`[STUDENT TESTS] Found ${processedTests.length} tests for student ${student._id}.`);

        res.json({
            success: true,
            data: processedTests
        });
    } catch (error) {
        console.error('[STUDENT TESTS] Error fetching student tests:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

app.get('/student/tests/:id', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'student') {
            return res.status(403).json({ success: false, message: 'Access denied. Student role required.' });
        }

                const student = await Student.findOne({ _id: req.user.id, isDeleted: { $ne: true } });
        if (!student || !student.classId) {
            return res.status(404).json({ success: false, message: 'Student class not found' });
        }

        const test = await Test.findById(req.params.id)
            .populate('classId', 'name')
            .populate('subjectId', 'name');

        if (!test) {
            return res.status(404).json({ success: false, message: 'Test not found' });
        }

        const now = new Date();
        if (test.classId._id.toString() !== student.classId.toString() ||
            !test.isActive ||
            test.startDate > now ||
            test.endDate < now) {
            return res.status(403).json({ success: false, message: 'Test is not available' });
        }

        const hasTakenTest = student.testResults.some(result => result.testId === req.params.id);
        if (hasTakenTest) {
            return res.status(403).json({ success: false, message: 'You have already taken this test' });
        }

        if (!test.questions || test.questions.length === 0) {
            console.log(`[STUDENT TEST DETAIL] Test ${test.title} has no questions. Looking for QuestionSet...`);

            const questionSet = await QuestionSet.findOne({
                classId: test.classId._id,
                subjectId: test.subjectId._id,
                isActive: true
            });

            if (questionSet && questionSet.questions && questionSet.questions.length > 0) {
                console.log(`[STUDENT TEST DETAIL] Found QuestionSet "${questionSet.title}" with ${questionSet.questions.length} questions.`);

                test.questions = questionSet.questions;
                await test.save();

                console.log(`[STUDENT TEST DETAIL] Added ${questionSet.questions.length} questions to test ${test.title}`);
            } else {
                console.log(`[STUDENT TEST DETAIL] No QuestionSet found for Class: ${test.classId.name}, Subject: ${test.subjectId.name}.`);

                return res.status(403).json({
                    success: false,
                    message: 'This test has no questions available. Please contact your teacher.',
                    details: {
                        testId: test._id,
                        testTitle: test.title,
                        classId: test.classId._id,
                        subjectId: test.subjectId._id,
                        questionSetFound: !!questionSet
                    }
                });
            }
        }

        res.json({
            success: true,
            data: test
        });
    } catch (error) {
        console.error('Error fetching test:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

app.post('/student/tests/:id/submit', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'student') {
            return res.status(403).json({ success: false, message: 'Access denied. Student role required.' });
        }

        const { answers } = req.body;

        if (!answers || !Array.isArray(answers)) {
            return res.status(400).json({ success: false, message: 'Answers are required' });
        }

        const student = await Student.findOne({ _id: req.user.id, isDeleted: { $ne: true } }).populate('classId');
        if (!student) {
            return res.status(404).json({ success: false, message: 'Student not found' });
        }

        const test = await Test.findById(req.params.id);
        if (!test) {
            return res.status(404).json({ success: false, message: 'Test not found' });
        }

        const now = new Date();
        if (test.classId.toString() !== student.classId._id.toString() ||
            !test.isActive ||
            test.startDate > now ||
            test.endDate < now) {
            return res.status(403).json({ success: false, message: 'Test is not available' });
        }

        const hasTakenTest = student.testResults.some(result => result.testId === req.params.id);
        if (hasTakenTest) {
            return res.status(403).json({ success: false, message: 'You have already taken this test' });
        }

        let score = 0;
        const totalQuestions = test.questions.length;

        for (let i = 0; i < test.questions.length; i++) {
            if (answers[i] === test.questions[i].correctAnswer) {
                score++;
            }
        }

        const percentage = Math.round((score / totalQuestions) * 100);
        const passed = percentage >= test.passMark;

        const testResult = {
            testId: test._id,
            score,
            totalQuestions,
            percentage,
            passed,
            date: new Date()
        };

        student.testResults.push(testResult);
        await student.save();

        res.json({
            success: true,
            message: 'Test submitted successfully',
            data: {
                score,
                totalQuestions,
                percentage,
                passed
            }
        });
    } catch (error) {
        console.error('Error submitting test:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

// ===================================================================
// *** FEES ACCESS TOGGLE ROUTES ***
// ===================================================================

// GET - Get fees status summary for all students
app.get('/students/fees-summary', authenticateToken, async (req, res) => {
    try {
        const summary = await Student.aggregate([
            {
                $match: { isDeleted: { $ne: true } }, // Hide deleted students
                $group: {
                    _id: null,
                    totalStudents: { $sum: 1 },
                    owingFees: { $sum: { $cond: [{ $eq: ['$owingFees', true] }, 1, 0] } },
                    feesCleared: { $sum: { $cond: [{ $eq: ['$owingFees', false] }, 1, 0] } },
                    accessGranted: { $sum: { $cond: [{ $eq: ['$feesAccessGranted', true] }, 1, 0] } },
                    accessBlocked: { $sum: { $cond: [{ $and: [{ $eq: ['$owingFees', true] }, { $eq: ['$feesAccessGranted', false] }] }, 1, 0] } }
                }
            }
        ]);

        res.json({
            success: true,
            data: summary.length > 0 ? summary[0] : {
                totalStudents: 0,
                owingFees: 0,
                feesCleared: 0,
                accessGranted: 0,
                accessBlocked: 0
            }
        });
    } catch (error) {
        console.error('[FEES SUMMARY] Error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Internal server error', 
            error: error.message 
        });
    }
});

// ===================================================================
// *** END OF FEES ACCESS TOGGLE ROUTES ***
// ===================================================================

app.get('/student/test-results', authenticateToken, checkResultAccess, async (req, res) => {
    try {
        // If middleware blocked access, response was already sent
        if (res.headersSent) return;

        if (req.user.role !== 'student') {
            return res.status(403).json({ success: false, message: 'Access denied. Student role required.' });
        }

        const student = await Student.findOne({ _id: req.user.id, isDeleted: { $ne: true } }).select('testResults');
        if (!student) {
            return res.status(404).json({ success: false, message: 'Student not found' });
        }

        if (student.testResults.length === 0) {
            return res.json({ success: true, data: [] });
        }

        const studentTestIds = student.testResults.map(result => result.testId);

        const publishedTests = await Test.find({
            _id: { $in: studentTestIds },
            resultsPublished: true
        })
            .populate('classId', 'name')
            .populate('subjectId', 'name')
            .select('title duration passMark resultsPublished publishedAt');

        const publishedTestData = new Map(
            publishedTests.map(test => [test._id.toString(), test])
        );

        const detailedResults = student.testResults
            .filter(result => publishedTestData.has(result.testId.toString()))
            .map(result => {
                return {
                    ...result.toObject(),
                    test: publishedTestData.get(result.testId.toString())
                };
            });

        console.log(`[STUDENT RESULTS] Fetched ${detailedResults.length} published results for student ${req.user.id}.`);

        res.json({
            success: true,
            data: detailedResults,
            resultSchedule: req.resultSchedule || null  // ✅ Include schedule
        });
    } catch (error) {
        console.error('Error fetching student test results:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

app.get('/student/test-schedule', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'student') {
            return res.status(403).json({ success: false, message: 'Access denied. Student role required.' });
        }

                const student = await Student.findOne({ _id: req.user.id, isDeleted: { $ne: true } });
        if (!student) {
            return res.status(404).json({ success: false, message: 'Student not found' });
        }

        if (!student.classId) {
            return res.status(404).json({ success: false, message: 'Student class not found' });
        }

        const allTests = await Test.find({
            classId: student.classId
        })
            .populate('classId', 'name')
            .populate('subjectId', 'name')
            .sort({ startDate: 1 });

        const now = new Date();
        const processedTests = allTests.map(test => {
            const startDate = new Date(test.startDate);
            const endDate = new Date(test.endDate);

            let status, statusClass, statusText;

            if (now < startDate) {
                status = 'upcoming';
                statusClass = 'status-upcoming';
                statusText = 'Upcoming';
            } else if (now >= startDate && now <= endDate) {
                status = 'active';
                statusClass = 'status-active';
                statusText = 'Available Now';
            } else {
                status = 'expired';
                statusClass = 'status-expired';
                statusText = 'Expired';
            }

            let timeRemaining;
            if (now < startDate) {
                const diff = startDate - now;
                const days = Math.floor(diff / (1000 * 60 * 60 * 24));
                const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
                const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));

                if (days > 0) {
                    timeRemaining = `Starts in ${days} day${days > 1 ? 's' : ''}`;
                } else if (hours > 0) {
                    timeRemaining = `Starts in ${hours} hour${hours > 1 ? 's' : ''}`;
                } else {
                    timeRemaining = `Starts in ${minutes} minute${minutes > 1 ? 's' : ''}`;
                }
            } else if (now <= endDate) {
                const diff = endDate - now;
                const hours = Math.floor(diff / (1000 * 60 * 60));
                const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));

                if (hours > 0) {
                    timeRemaining = `${hours} hour${hours > 1 ? 's' : ''} remaining`;
                } else {
                    timeRemaining = `${minutes} minute${minutes > 1 ? 's' : ''} remaining`;
                }
            } else {
                const howLongAgo = now - endDate;
                const days = Math.floor(howLongAgo / (1000 * 60 * 60 * 24));
                const hours = Math.floor((howLongAgo % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));

                if (days > 0) {
                    timeRemaining = `Ended ${days} day${days > 1 ? 's' : ''} ago`;
                } else if (hours > 0) {
                    timeRemaining = `Ended ${hours} hour${hours > 1 ? 's' : ''} ago`;
                } else {
                    timeRemaining = 'Just ended';
                }
            }

            const hasTakenTest = student.testResults.some(result => result.testId.toString() === test._id.toString());

            return {
                ...test.toObject(),
                status,
                statusClass,
                statusText,
                timeRemaining,
                hasTakenTest,
                canTake: status === 'active' && !hasTakenTest
            };
        });

        res.json({
            success: true,
            data: processedTests
        });
    } catch (error) {
        console.error('[STUDENT TEST SCHEDULE] Error fetching student test schedule:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

app.get('/student/all-tests', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'student') {
            return res.status(403).json({ success: false, message: 'Access denied. Student role required.' });
        }

                const student = await Student.findOne({ _id: req.user.id, isDeleted: { $ne: true } });
        if (!student || !student.classId) {
            return res.status(404).json({ success: false, message: 'Student class not found' });
        }

        const tests = await Test.find({
            classId: student.classId
        })
            .populate('classId', 'name')
            .populate('subjectId', 'name')
            .sort({ startDate: 1 });

        const now = new Date();
        const processedTests = tests.map(test => {
            const startDate = new Date(test.startDate);
            const endDate = new Date(test.endDate);

            let status;

            if (now < startDate) {
                status = 'upcoming';
            } else if (now >= startDate && now <= endDate) {
                status = 'active';
            } else {
                status = 'expired';
            }

            const hasTakenTest = student.testResults.some(result => result.testId.toString() === test._id.toString());

            return {
                ...test.toObject(),
                status,
                hasTakenTest
            };
        });

        res.json({
            success: true,
            data: processedTests
        });
    } catch (error) {
        console.error('[STUDENT ALL TESTS] Error fetching all student tests:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

// ===================================================================
// *** TEST RESULTS ROUTES ***
// ===================================================================

app.post('/test-results', authenticateToken, async (req, res) => {
    try {
        const { studentId, testId, score, totalQuestions, percentage, timeTaken } = req.body;
        const student = await Student.findById(studentId);
        if (!student) {
            return res.status(404).json({ success: false, message: 'Student not found' });
        }

        student.testResults.push({ testId, score, totalQuestions, percentage, timeTaken });
        await student.save();

        res.json({ success: true, message: 'Test results saved successfully' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

app.get('/test-results', authenticateToken, isTeacherOrAdmin, async (req, res) => {
    try {
        const { testId, classId, subjectId, studentId, page = 1, limit = 10 } = req.query;
        const skip = (page - 1) * limit;

        const query = {};

        if (testId) query.testId = testId;
        if (classId) query.classId = classId;
        if (subjectId) query.subjectId = subjectId;
        if (studentId) query.studentId = studentId;

        const students = await Student.find({
            'testResults': { $exists: true, $ne: [] }
        })
            .populate('classId', 'name level section')
            .select('firstName lastName admissionNumber classId testResults');

        let allResults = [];

        students.forEach(student => {
            student.testResults.forEach(result => {
                let includeResult = true;

                if (testId && result.testId.toString() !== testId) includeResult = false;

                if (includeResult) {
                    allResults.push({
                        studentId: student._id,
                        studentName: `${student.firstName} ${student.lastName}`,
                        admissionNumber: student.admissionNumber,
                        classId: student.classId ? student.classId._id : null,
                        className: student.classId ? student.classId.name : 'Unassigned',
                        classLevel: student.classId ? student.classId.level : 'Unassigned',
                        ...result.toObject()
                    });
                }
            });
        });

        const testIds = [...new Set(allResults.map(r => r.testId.toString()))];
        const tests = await Test.find({ _id: { $in: testIds } })
            .populate('subjectId', 'name code')
            .populate('classId', 'name level section');

        const testMap = {};
        tests.forEach(test => {
            testMap[test._id.toString()] = test;
        });

        let filteredResults = allResults.filter(result => {
            const test = testMap[result.testId.toString()];
            if (!test) return false;

            if (classId && (!test.classId || test.classId._id.toString() !== classId)) return false;
            if (subjectId && (!test.subjectId || test.subjectId._id.toString() !== subjectId)) return false;

            result.testTitle = test.title;
            result.subjectId = test.subjectId ? test.subjectId._id : null;
            result.subjectName = test.subjectId ? test.subjectId.name : 'Unknown Subject';
            result.subjectCode = test.subjectId ? test.subjectId.code : '';
            result.testClassId = test.classId ? test.classId._id : null;
            result.testClassName = test.classId ? test.classId.name : 'Unknown Class';
            result.testClassLevel = test.classId ? test.classId.level : '';
            result.testStartDate = test.startDate;
            result.testEndDate = test.endDate;
            result.passMark = test.passMark;
            result.resultsPublished = test.resultsPublished;

            return true;
        });

        filteredResults.sort((a, b) => new Date(b.date) - new Date(a.date));

        const total = filteredResults.length;
        const paginatedResults = filteredResults.slice(skip, skip + parseInt(limit));

        res.json({
            success: true,
            data: paginatedResults,
            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total,
                pages: Math.ceil(total / limit)
            }
        });
    } catch (error) {
        console.error('Error fetching test results:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

app.get('/test-results/test/:testId', authenticateToken, isTeacherOrAdmin, async (req, res) => {
    try {
        const { testId } = req.params;

        const test = await Test.findById(testId)
            .populate('classId', 'name level section')
            .populate('subjectId', 'name code')
            .populate('createdBy', 'firstName lastName');

        if (!test) {
            return res.status(404).json({
                success: false,
                message: 'Test not found'
            });
        }

        // --- FIXED TEACHER AUTHORIZATION LOGIC ---
        if (req.user.role === 'teacher') {
            if (!test.classId || !test.subjectId) {
                return res.status(400).json({
                    success: false,
                    message: 'Test is missing class or subject data. Cannot verify access.'
                });
            }

            const isAssigned = await TeacherAssignment.findOne({
                teacher_id: req.user.id,
                class_id: test.classId._id,
                subject_id: test.subjectId._id,
                isActive: true
            });

            // FIXED: Safely check createdBy
            const isCreator = test.createdBy && test.createdBy._id && test.createdBy._id.toString() === req.user.id;

            if (!isAssigned && !isCreator) {
                return res.status(403).json({
                    success: false,
                    message: 'Access denied. You are not assigned to this class and subject.'
                });
            }
        }

        if (!test.classId) {
            return res.status(400).json({
                success: false,
                message: 'This test is not assigned to a valid class.'
            });
        }

         const students = await Student.find({ classId: test.classId._id, isDeleted: { $ne: true } })
            .select('firstName lastName admissionNumber testResults');

        const results = [];
        let totalScore = 0;
        let passedCount = 0;
        let scores = [];

        students.forEach(student => {
            const result = student.testResults.find(r => r.testId.toString() === testId);

            if (result) {
                totalScore += result.percentage;
                scores.push(result.percentage);
                if (result.passed) passedCount++;

                results.push({
                    studentId: student._id,
                    studentName: `${student.firstName} ${student.lastName}`,
                    admissionNumber: student.admissionNumber,
                    score: result.score,
                    totalQuestions: result.totalQuestions,
                    percentage: result.percentage,
                    passed: result.passed,
                    dateTaken: result.date,
                    timeTaken: result.timeTaken
                });
            } else {
                results.push({
                    studentId: student._id,
                    studentName: `${student.firstName} ${student.lastName}`,
                    admissionNumber: student.admissionNumber,
                    score: 0,
                    totalQuestions: 0,
                    percentage: 0,
                    passed: false,
                    dateTaken: null,
                    timeTaken: 0,
                    notTaken: true
                });
            }
        });

        const averageScore = scores.length > 0 ? totalScore / scores.length : 0;
        const passRate = scores.length > 0 ? (passedCount / scores.length) * 100 : 0;
        const highestScore = scores.length > 0 ? Math.max(...scores) : 0;
        const lowestScore = scores.length > 0 ? Math.min(...scores) : 0;

        const gradeDistribution = { A: 0, B: 0, C: 0, D: 0, F: 0 };
        scores.forEach(score => {
            if (score >= 90) gradeDistribution.A++;
            else if (score >= 80) gradeDistribution.B++;
            else if (score >= 70) gradeDistribution.C++;
            else if (score >= 60) gradeDistribution.D++;
            else gradeDistribution.F++;
        });

        res.json({
            success: true,
            data: {
                test: {
                    testId: test._id,
                    title: test.title,
                    class: test.classId,
                    subject: test.subjectId,
                    duration: test.duration,
                    startDate: test.startDate,
                    endDate: test.endDate,
                    passMark: test.passMark,
                    resultsPublished: test.resultsPublished,
                    publishedAt: test.publishedAt,
                    createdBy: test.createdBy
                },
                results,
                statistics: {
                    totalStudents: students.length,
                    takenCount: scores.length,
                    notTakenCount: students.length - scores.length,
                    averageScore: Math.round(averageScore * 100) / 100,
                    passRate: Math.round(passRate * 100) / 100,
                    highestScore,
                    lowestScore,
                    gradeDistribution
                }
            }
        });
    } catch (error) {
        console.error('Error fetching test results for test:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

app.get('/test-results/class/:classId', authenticateToken, isTeacherOrAdmin, async (req, res) => {
    try {
        const { classId } = req.params;
        const { subjectId } = req.query;

        const classData = await Class.findById(classId)
            .populate('teacherId', 'firstName lastName')
            .populate('subjects', 'name code');

        if (!classData) {
            return res.status(404).json({
                success: false,
                message: 'Class not found'
            });
        }

        // FIXED: Safely check teacherId
        if (req.user.role === 'teacher' && (!classData.teacherId || classData.teacherId._id.toString() !== req.user.id)) {
            return res.status(403).json({
                success: false,
                message: 'Access denied. You can only view results for your own classes.'
            });
        }

        const testQuery = { classId };
        if (subjectId) testQuery.subjectId = subjectId;

        const tests = await Test.find(testQuery)
            .populate('subjectId', 'name code')
            .sort({ startDate: -1 });

                const students = await Student.find({ classId, isDeleted: { $ne: true } })
            .select('firstName lastName admissionNumber testResults');

        const studentResultsByTest = {};

        tests.forEach(test => {
            // FIXED: Safely assign subject data
            studentResultsByTest[test._id.toString()] = {
                testId: test._id,
                testTitle: test.title,
                subjectId: test.subjectId ? test.subjectId._id : null,
                subjectName: test.subjectId ? test.subjectId.name : 'Unknown Subject',
                subjectCode: test.subjectId ? test.subjectId.code : '',
                startDate: test.startDate,
                endDate: test.endDate,
                passMark: test.passMark,
                resultsPublished: test.resultsPublished,
                results: []
            };
        });

        students.forEach(student => {
            student.testResults.forEach(result => {
                const testId = result.testId.toString();

                if (studentResultsByTest[testId]) {
                    studentResultsByTest[testId].results.push({
                        studentId: student._id,
                        studentName: `${student.firstName} ${student.lastName}`,
                        admissionNumber: student.admissionNumber,
                        score: result.score,
                        totalQuestions: result.totalQuestions,
                        percentage: result.percentage,
                        passed: result.passed,
                        dateTaken: result.date,
                        timeTaken: result.timeTaken
                    });
                }
            });
        });

        const resultsWithStats = Object.values(studentResultsByTest).map(testResult => {
            const scores = testResult.results.map(r => r.percentage);
            const passedCount = testResult.results.filter(r => r.passed).length;

            return {
                ...testResult,
                statistics: {
                    totalStudents: students.length,
                    takenCount: scores.length,
                    notTakenCount: students.length - scores.length,
                    averageScore: scores.length > 0 ?
                        Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 100) / 100 : 0,
                    passRate: scores.length > 0 ?
                        Math.round((passedCount / scores.length) * 100) / 100 : 0,
                    highestScore: scores.length > 0 ? Math.max(...scores) : 0,
                    lowestScore: scores.length > 0 ? Math.min(...scores) : 0
                }
            };
        });

        res.json({
            success: true,
            data: {
                class: {
                    classId: classData._id,
                    name: classData.name,
                    level: classData.level,
                    section: classData.section,
                    teacher: classData.teacherId,
                    subjects: classData.subjects
                },
                testResults: resultsWithStats
            }
        });
    } catch (error) {
        console.error('Error fetching test results for class:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

app.get('/test-results/student/:studentId', authenticateToken, async (req, res) => {
    try {
        const { studentId } = req.params;

        if (req.user.role === 'student' && req.user.id !== studentId) {
            return res.status(403).json({
                success: false,
                message: 'Access denied. You can only view your own test results.'
            });
        }

        const student = await Student.findById(studentId)
            .populate('classId', 'name level section');

        if (!student) {
            return res.status(404).json({
                success: false,
                message: 'Student not found'
            });
        }

        const testIds = student.testResults.map(r => r.testId);

        const tests = await Test.find({ _id: { $in: testIds } })
            .populate('subjectId', 'name code')
            .populate('classId', 'name level section')
            .populate('createdBy', 'firstName lastName');

        const testMap = {};
        tests.forEach(test => {
            testMap[test._id.toString()] = test;
        });

        const results = student.testResults.map(result => {
            const test = testMap[result.testId.toString()];

            // FIXED: Safely assign class and subject data
            return {
                testId: result.testId,
                testTitle: test ? test.title : 'Unknown Test',
                subjectId: test && test.subjectId ? test.subjectId._id : null,
                subjectName: test && test.subjectId ? test.subjectId.name : 'Unknown Subject',
                subjectCode: test && test.subjectId ? test.subjectId.code : '',
                classId: test && test.classId ? test.classId._id : null,
                className: test && test.classId ? test.classId.name : 'Unknown Class',
                classLevel: test && test.classId ? test.classId.level : '',
                testStartDate: test ? test.startDate : null,
                testEndDate: test ? test.endDate : null,
                passMark: test ? test.passMark : 0,
                resultsPublished: test ? test.resultsPublished : false,
                score: result.score,
                totalQuestions: result.totalQuestions,
                percentage: result.percentage,
                passed: result.passed,
                dateTaken: result.date,
                timeTaken: result.timeTaken
            };
        });

        results.sort((a, b) => new Date(b.dateTaken) - new Date(a.dateTaken));

        const scores = results.map(r => r.percentage);
        const passedCount = results.filter(r => r.passed).length;

        const overallStats = {
            totalTests: results.length,
            averageScore: scores.length > 0 ?
                Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 100) / 100 : 0,
            passRate: scores.length > 0 ?
                Math.round((passedCount / scores.length) * 100) / 100 : 0,
            highestScore: scores.length > 0 ? Math.max(...scores) : 0,
            lowestScore: scores.length > 0 ? Math.min(...scores) : 0
        };

        const resultsBySubject = {};
        results.forEach(result => {
            const subjectId = result.subjectId ? result.subjectId.toString() : 'unknown';

            if (!resultsBySubject[subjectId]) {
                resultsBySubject[subjectId] = {
                    subjectId: result.subjectId,
                    subjectName: result.subjectName,
                    subjectCode: result.subjectCode,
                    results: [],
                    statistics: {
                        totalTests: 0,
                        averageScore: 0,
                        passRate: 0,
                        highestScore: 0,
                        lowestScore: 0
                    }
                };
            }

            resultsBySubject[subjectId].results.push(result);
        });

        Object.keys(resultsBySubject).forEach(subjectId => {
            const subject = resultsBySubject[subjectId];
            const subjectScores = subject.results.map(r => r.percentage);
            const subjectPassedCount = subject.results.filter(r => r.passed).length;

            subject.statistics = {
                totalTests: subject.results.length,
                averageScore: subjectScores.length > 0 ?
                    Math.round((subjectScores.reduce((a, b) => a + b, 0) / subjectScores.length) * 100) / 100 : 0,
                passRate: subjectScores.length > 0 ?
                    Math.round((subjectPassedCount / subjectScores.length) * 100) / 100 : 0,
                highestScore: subjectScores.length > 0 ? Math.max(...subjectScores) : 0,
                lowestScore: subjectScores.length > 0 ? Math.min(...subjectScores) : 0
            };
        });

        res.json({
            success: true,
            data: {
                student: {
                    studentId: student._id,
                    firstName: student.firstName,
                    lastName: student.lastName,
                    admissionNumber: student.admissionNumber,
                    class: student.classId
                },
                results,
                overallStats,
                resultsBySubject: Object.values(resultsBySubject)
            }
        });
    } catch (error) {
        console.error('Error fetching test results for student:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

app.get('/test-results/export/:testId', authenticateToken, isTeacherOrAdmin, async (req, res) => {
    try {
        const { testId } = req.params;

        const test = await Test.findById(testId)
            .populate('classId', 'name level section')
            .populate('subjectId', 'name code')
            .populate('createdBy', 'firstName lastName');

        if (!test) {
            return res.status(404).json({
                success: false,
                message: 'Test not found'
            });
        }

        // FIXED: Safely check createdBy
        if (req.user.role === 'teacher' && (!test.createdBy || test.createdBy._id.toString() !== req.user.id)) {
            return res.status(403).json({
                success: false,
                message: 'Access denied. You can only export results for your own tests.'
            });
        }

        // FIXED: Check if classId exists before finding students
        if (!test.classId) {
            return res.status(400).json({
                success: false,
                message: 'This test is not assigned to a valid class.'
            });
        }

                const students = await Student.find({ classId: test.classId._id, isDeleted: { $ne: true } })
            .select('firstName lastName admissionNumber testResults');

        const results = [];

        students.forEach(student => {
            const result = student.testResults.find(r => r.testId.toString() === testId);

            if (result) {
                results.push({
                    'Admission Number': student.admissionNumber,
                    'Student Name': `${student.firstName} ${student.lastName}`,
                    'Score': result.score,
                    'Total Questions': result.totalQuestions,
                    'Percentage': `${result.percentage}%`,
                    'Passed': result.passed ? 'Yes' : 'No',
                    'Date Taken': new Date(result.date).toLocaleDateString(),
                    'Time Taken (minutes)': Math.round(result.timeTaken / 60)
                });
            } else {
                results.push({
                    'Admission Number': student.admissionNumber,
                    'Student Name': `${student.firstName} ${student.lastName}`,
                    'Score': 0,
                    'Total Questions': 0,
                    'Percentage': '0%',
                    'Passed': 'No',
                    'Date Taken': 'Not taken',
                    'Time Taken (minutes)': 0
                });
            }
        });

        if (results.length === 0) {
             return res.status(404).json({ success: false, message: 'No students found to export.' });
        }

        const csv = [
            Object.keys(results[0]).join(','),
            ...results.map(result => Object.values(result).map(value => `"${value}"`).join(','))
        ].join('\n');

        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', `attachment; filename="${test.title.replace(/[^a-z0-9]/gi, '_')}_results.csv"`);

        res.send(csv);
    } catch (error) {
        console.error('Error exporting test results:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

app.delete('/test-results/:studentId/:testId', authenticateToken, isTeacherOrAdmin, async (req, res) => {
    try {
        const { studentId, testId } = req.params;

        const test = await Test.findById(testId);

        if (!test) {
            return res.status(404).json({
                success: false,
                message: 'Test not found'
            });
        }

        // FIXED: Safely check createdBy
        if (req.user.role === 'teacher' && (!test.createdBy || test.createdBy.toString() !== req.user.id)) {
            return res.status(403).json({
                success: false,
                message: 'Access denied. You can only delete results for your own tests.'
            });
        }

        const student = await Student.findById(studentId);
        if (!student) {
            return res.status(404).json({
                success: false,
                message: 'Student not found'
            });
        }

        const testResultIndex = student.testResults.findIndex(
            result => result.testId.toString() === testId
        );

        if (testResultIndex === -1) {
            return res.status(404).json({
                success: false,
                message: 'Test result not found'
            });
        }

        const removedResult = student.testResults.splice(testResultIndex, 1)[0];
        await student.save();

        res.json({
            success: true,
            message: 'Test result deleted successfully',
            data: {
                studentId: student._id,
                testId: testId,
                deletedResult: removedResult
            }
        });
    } catch (error) {
        console.error('Error deleting test result:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

app.delete('/test-results/student/:studentId/all', authenticateToken, isTeacherOrAdmin, async (req, res) => {
    try {
        const { studentId } = req.params;

        console.log(`[DELETE ALL RESULTS] Attempting to delete all results for student ${studentId}`);

        const student = await Student.findById(studentId);
        if (!student) {
            console.log(`[DELETE ALL RESULTS] Student not found: ${studentId}`);
            return res.status(404).json({
                success: false,
                message: 'Student not found'
            });
        }

        const resultsCount = student.testResults.length;

        if (resultsCount === 0) {
            return res.status(404).json({
                success: false,
                message: 'No test results found for this student'
            });
        }

        student.testResults = [];
        await student.save();

        console.log(`[DELETE ALL RESULTS] Successfully deleted ${resultsCount} results for student ${studentId}`);

        res.json({
            success: true,
            message: `Successfully deleted ${resultsCount} test results for ${student.firstName} ${student.lastName}`,
            data: {
                studentId: student._id,
                studentName: `${student.firstName} ${student.lastName}`,
                admissionNumber: student.admissionNumber,
                deletedCount: resultsCount
            }
        });
    } catch (error) {
        console.error('[DELETE ALL RESULTS] Error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});
app.delete('/test-results/delete-all', authenticateToken, isTeacherOrAdmin, async (req, res) => {
    try {
        console.log('[DELETE ALL TEST RESULTS] Attempting to delete all test results in the system');

        if (req.user.role !== 'admin') {
            return res.status(403).json({
                success: false,
                message: 'Access denied. Admin role required.'
            });
        }

        const students = await Student.find({});

        if (students.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'No students found in the system'
            });
        }

        let totalResultsToDelete = 0;
        students.forEach(student => {
            totalResultsToDelete += student.testResults.length;
        });

        if (totalResultsToDelete === 0) {
            return res.status(404).json({
                success: false,
                message: 'No test results found in the system'
            });
        }

        await Student.updateMany(
            {},
            { $set: { testResults: [] } }
        );

        console.log(`[DELETE ALL TEST RESULTS] Successfully deleted ${totalResultsToDelete} results from ${students.length} students`);

        res.json({
            success: true,
            message: `Successfully deleted ${totalResultsToDelete} test results from the entire system`,
            data: {
                totalStudents: students.length,
                deletedCount: totalResultsToDelete
            }
        });
    } catch (error) {
        console.error('[DELETE ALL TEST RESULTS] Error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});
// ===================================================================
// *** ADMIN UTILITY ROUTES ***
// ===================================================================

app.post('/admin/add-questionset-to-test', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        const { testId, questionSetId } = req.body;

        if (!testId || !questionSetId) {
            return res.status(400).json({ success: false, message: 'Test ID and QuestionSet ID are required' });
        }

        const test = await Test.findById(testId);
        if (!test) {
            return res.status(404).json({ success: false, message: 'Test not found' });
        }

        const questionSet = await QuestionSet.findById(questionSetId);
        if (!questionSet) {
            return res.status(404).json({ success: false, message: 'QuestionSet not found' });
        }

        if (test.classId.toString() !== questionSet.classId.toString() ||
            test.subjectId.toString() !== questionSet.subjectId.toString()) {
            return res.status(400).json({
                success: false,
                message: 'QuestionSet is not compatible with this Test. Class and Subject must match.'
            });
        }

        test.questions = questionSet.questions;
        await test.save();

        console.log(`[ADD-QUESTIONSET-TO-TEST] Added ${questionSet.questions.length} questions from "${questionSet.title}" to test "${test.title}"`);

        res.json({
            success: true,
            message: `Successfully added ${questionSet.questions.length} questions to the test`,
            data: {
                testId: test._id,
                testTitle: test.title,
                questionSetId: questionSet._id,
                questionSetTitle: questionSet.title,
                questionsCount: questionSet.questions.length
            }
        });

    } catch (error) {
        console.error('[ADD-QUESTIONSET-TO-TEST] Error adding QuestionSet to Test:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

app.post('/admin/fix-all-tests', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        const testsWithoutQuestions = await Test.find({
            $or: [
                { questions: { $exists: false } },
                { questions: { $size: 0 } }
            ]
        }).populate(['classId', 'subjectId']);

        if (testsWithoutQuestions.length === 0) {
            return res.json({
                success: true,
                message: 'All tests already have questions',
                data: {
                    fixed: 0
                }
            });
        }

        let fixedCount = 0;

        for (const test of testsWithoutQuestions) {
            try {
                const availableQuestions = await Question.find({
                    classId: test.classId._id,
                    subjectId: test.subjectId._id
                });

                if (availableQuestions.length > 0) {
                    const selectedQuestions = availableQuestions
                        .sort(() => 0.5 - Math.random())
                        .slice(0, Math.min(10, availableQuestions.length))
                        .map(q => ({
                            questionText: q.questionText,
                            options: q.options,
                            correctAnswer: q.correctAnswer,
                            difficulty: q.difficulty,
                            explanation: q.explanation
                        }));

                    test.questions = selectedQuestions;
                    await test.save();

                    console.log(`[FIX-ALL-TESTS] Added ${selectedQuestions.length} questions to test ${test.title}`);
                    fixedCount++;
                } else {
                    const sampleQuestions = [
                        {
                            questionText: `Sample question 1 for ${test.subjectId.name}`,
                            options: ["Option A", "Option B", "Option C", "Option D"],
                            correctAnswer: 0,
                            difficulty: "easy",
                            explanation: "This is a sample question explanation"
                        },
                        {
                            questionText: `Sample question 2 for ${test.subjectId.name}`,
                            options: ["Option A", "Option B", "Option C", "Option D"],
                            correctAnswer: 1,
                            difficulty: "medium",
                            explanation: "This is a sample question explanation"
                        },
                        {
                            questionText: `Sample question 3 for ${test.subjectId.name}`,
                            options: ["Option A", "Option B", "Option C", "Option D"],
                            correctAnswer: 2,
                            difficulty: "hard",
                            explanation: "This is a sample question explanation"
                        }
                    ];

                    test.questions = sampleQuestions;
                    await test.save();

                    console.log(`[FIX-ALL-TESTS] Added ${sampleQuestions.length} sample questions to test ${test.title}`);
                    fixedCount++;
                }
            } catch (error) {
                console.error(`[FIX-ALL-TESTS] Error fixing test ${test.title}:`, error);
            }
        }

        res.json({
            success: true,
            message: `Successfully fixed ${fixedCount} tests`,
            data: {
                total: testsWithoutQuestions.length,
                fixed: fixedCount
            }
        });

    } catch (error) {
        console.error('[FIX-ALL-TESTS] Error fixing all tests:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

app.post('/admin/fix-science-test', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        const scienceSubject = await Subject.findOne({ name: 'Science' });
        if (!scienceSubject) {
            const newScienceSubject = new Subject({
                name: 'Science',
                code: 'SCI',
                classLevel: 'All',
                description: 'Science questions for various topics'
            });
            await newScienceSubject.save();
            console.log('[FIX-SCIENCE-TEST] Created Science subject');
        }

        const scienceTests = await Test.find({ subjectId: scienceSubject._id });

        if (scienceTests.length === 0) {
            return res.status(404).json({ success: false, message: 'No Science tests found' });
        }

        const teacher = await Teacher.findOne();

        const existingQuestions = await Question.find({ subjectId: scienceSubject._id });

        if (existingQuestions.length === 0) {
            const scienceQuestions = [
                {
                    classId: scienceTests[0].classId,
                    subjectId: scienceSubject._id,
                    questionText: "What is the chemical symbol for water?",
                    options: ["H2O", "CO2", "O2", "H2"],
                    correctAnswer: 0,
                    difficulty: "easy",
                    teacherId: teacher ? teacher._id : null,
                    explanation: "Water is composed of two hydrogen atoms and one oxygen atom, giving it the chemical formula H2O."
                },
                {
                    classId: scienceTests[0].classId,
                    subjectId: scienceSubject._id,
                    questionText: "Which of the following is a renewable source of energy?",
                    options: ["Coal", "Natural Gas", "Solar Power", "Oil"],
                    correctAnswer: 2,
                    difficulty: "medium",
                    teacherId: teacher ? teacher._id : null,
                    explanation: "Solar power is a renewable energy source because it is derived from the sun's radiation."
                },
                {
                    classId: scienceTests[0].classId,
                    subjectId: scienceSubject._id,
                    questionText: "What is the process by which plants make their own food called?",
                    options: ["Respiration", "Photosynthesis", "Digestion", "Circulation"],
                    correctAnswer: 1,
                    difficulty: "easy",
                    teacherId: teacher ? teacher._id : null,
                    explanation: "Photosynthesis is the process by which green plants use sunlight, water, and carbon dioxide to create their own food."
                },
                {
                    classId: scienceTests[0].classId,
                    subjectId: scienceSubject._id,
                    questionText: "Which planet is known as the Red Planet?",
                    options: ["Venus", "Mars", "Jupiter", "Saturn"],
                    correctAnswer: 1,
                    difficulty: "easy",
                    teacherId: teacher ? teacher._id : null,
                    explanation: "Mars is known as the Red Planet because of its reddish appearance due to iron oxide on its surface."
                },
                {
                    classId: scienceTests[0].classId,
                    subjectId: scienceSubject._id,
                    questionText: "What is the force that opposes motion between two surfaces in contact called?",
                    options: ["Gravity", "Friction", "Magnetism", "Inertia"],
                    correctAnswer: 1,
                    difficulty: "medium",
                    teacherId: teacher ? teacher._id : null,
                    explanation: "Friction is the force that opposes motion between two surfaces in contact."
                }
            ];

            const createdQuestions = [];
            for (const questionData of scienceQuestions) {
                const question = new Question(questionData);
                await question.save();
                createdQuestions.push(question._id);
            }

            console.log(`[FIX-SCIENCE-TEST] Created ${createdQuestions.length} Science questions`);
        }

        const updatedTests = [];
        for (const test of scienceTests) {
            const availableQuestions = await Question.find({ subjectId: scienceSubject._id });

            if (availableQuestions.length > 0) {
                const questionsToAdd = availableQuestions.slice(0, 10);
                const questionIdsToAdd = questionsToAdd.map(q => q._id);

                const updatedTest = await Test.findByIdAndUpdate(
                    test._id,
                    {
                        $push: { questions: { $each: questionIdsToAdd } },
                        updatedAt: new Date()
                    },
                    { new: true, runValidators: true }
                ).populate(['classId', 'subjectId', 'questions']);

                updatedTests.push(updatedTest);
                console.log(`[FIX-SCIENCE-TEST] Added ${questionIdsToAdd.length} questions to test ${test.title}`);
            }
        }

        res.json({
            success: true,
            message: `Successfully fixed Science tests`,
            data: {
                testsUpdated: updatedTests.length,
                questionsCreated: existingQuestions.length === 0 ? 5 : 0,
                totalQuestions: updatedTests.reduce((sum, test) => sum + test.questions.length, 0)
            }
        });

    } catch (error) {
        console.error('[FIX-SCIENCE-TEST] Error fixing Science test:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

app.post('/admin/fix-test-dates', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        const now = new Date();

        const futureTests = await Test.find({
            isActive: true,
            startDate: { $gt: now }
        });

        if (futureTests.length === 0) {
            return res.json({
                success: true,
                message: 'No tests with future dates found. All tests are correctly configured.',
                data: {
                    checked: 0,
                    updated: 0
                }
            });
        }

        const bulkOps = futureTests.map(test => ({
            updateOne: {
                filter: { _id: test._id },
                update: { $set: { startDate: now, updatedAt: now } }
            }
        }));

        const result = await Test.bulkWrite(bulkOps);

        console.log(`[FIX-TEST-DATES] Checked and updated ${result.modifiedCount} tests.`);

        res.json({
            success: true,
            message: `Successfully updated ${result.modifiedCount} tests to start today.`,
            data: {
                checked: futureTests.length,
                updated: result.modifiedCount,
                updatedTestTitles: futureTests.map(t => t.title)
            }
        });

    } catch (error) {
        console.error('[FIX-TEST-DATES] Error fixing test dates:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

app.post('/admin/extend-test-dates', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        const { testId, daysToExtend = 7 } = req.body;

        if (!testId) {
            return res.status(400).json({ success: false, message: 'Test ID is required' });
        }

        const test = await Test.findById(testId);
        if (!test) {
            return res.status(404).json({ success: false, message: 'Test not found' });
        }

        const currentEndDate = new Date(test.endDate);
        const newEndDate = new Date(currentEndDate);
        newEndDate.setDate(newEndDate.getDate() + daysToExtend);

        const currentStartDate = new Date(test.startDate);
        const now = new Date();
        let newStartDate = currentStartDate;

        if (currentStartDate > now) {
            newStartDate = new Date();
            newStartDate.setDate(newStartDate.getDate() + 1);
            newStartDate.setHours(9, 0, 0, 0);
        }

        const updatedTest = await Test.findByIdAndUpdate(
            testId,
            {
                startDate: newStartDate,
                endDate: newEndDate,
                updatedAt: new Date()
            },
            { new: true, runValidators: true }
        ).populate(['classId', 'subjectId']);

        console.log(`[EXTEND-TEST-DATES] Extended test ${test.title}`);

        res.json({
            success: true,
            message: `Test dates extended by ${daysToExtend} days`,
            data: updatedTest
        });

    } catch (error) {
        console.error('[EXTEND-TEST-DATES] Error extending test dates:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

app.post('/admin/extend-all-tests', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        const { daysToExtend = 7 } = req.body;
        const now = new Date();

        const expiredTests = await Test.find({
            endDate: { $lt: now }
        });

        if (expiredTests.length === 0) {
            return res.json({
                success: true,
                message: 'No expired tests found',
                data: {
                    updated: 0
                }
            });
        }

        const bulkOps = expiredTests.map(test => {
            const currentEndDate = new Date(test.endDate);
            const newEndDate = new Date(currentEndDate);
            newEndDate.setDate(newEndDate.getDate() + daysToExtend);

            const currentStartDate = new Date(test.startDate);
            let newStartDate = currentStartDate;

            if (currentStartDate > now) {
                newStartDate = new Date();
                newStartDate.setDate(newStartDate.getDate() + 1);
                newStartDate.setHours(9, 0, 0, 0);
            } else {
                newStartDate = new Date();
                newStartDate.setHours(9, 0, 0, 0);
            }

            return {
                updateOne: {
                    filter: { _id: test._id },
                    update: {
                        startDate: newStartDate,
                        endDate: newEndDate,
                        updatedAt: new Date()
                    }
                }
            };
        });

        const result = await Test.bulkWrite(bulkOps);

        console.log(`[EXTEND-ALL-TESTS] Extended ${result.modifiedCount} tests by ${daysToExtend} days`);

        res.json({
            success: true,
            message: `Successfully extended ${result.modifiedCount} tests by ${daysToExtend} days`,
            data: {
                updated: result.modifiedCount,
                extendedTestTitles: expiredTests.map(t => t.title)
            }
        });

    } catch (error) {
        console.error('[EXTEND-ALL-TESTS] Error extending all tests:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});



// ============================================
// PRINCIPAL COMMENTS - GENERATE ENDPOINT
// Add this to your main server file (app.js/index.js)
// ============================================

// ===================================================================
// *** PRINCIPAL COMMENTS ROUTES ***
// ===================================================================

// Helper: Get fixed comment for a percentage
const getCommentForPercentage = (percentage, templates) => {
    const defaultTemplates = [
        { min: 90, max: 100, comment: 'An outstanding and brilliant performance. This student has demonstrated exceptional academic ability and consistency. Keep up the excellent work!' },
        { min: 80, max: 89, comment: 'A very commendable performance. The student shows great potential and dedication to studies. Continue to maintain this high standard.' },
        { min: 70, max: 79, comment: 'A good performance that shows understanding of the subjects. With more focused effort, this student can achieve even higher marks.' },
        { min: 60, max: 69, comment: 'A fair performance. The student needs to put in more effort and take studies more seriously to improve.' },
        { min: 50, max: 59, comment: 'An average performance. The student needs significant improvement. More attention to studies and consistent practice is required.' },
        { min: 40, max: 49, comment: 'Below average performance. The student requires extra attention, tutoring, and closer monitoring to catch up.' },
        { min: 0, max: 39, comment: 'Very poor performance. Urgent intervention is needed. Parents are advised to work closely with the school to support the student.' }
    ];

    const activeTemplates = (templates && templates.length > 0) ? templates : defaultTemplates;
    const match = activeTemplates.find(t => percentage >= t.min && percentage <= t.max);
    return match ? match.comment : 'Performance needs review.';
};

// Helper: Calculate student percentage from CA or test results
const calculateStudentPercentage = async (studentId, termId, sessionId) => {
    try {
        // Method 1: From Continuous Assessments (primary source)
        const caRecords = await ContinuousAssessment.find({
            studentId: studentId,
            termId: termId,
            sessionId: sessionId,
            status: 'approved'
        });

        if (caRecords && caRecords.length > 0) {
            const totalScore = caRecords.reduce((sum, ca) => sum + (ca.totalScore || 0), 0);
            return Math.round(totalScore / caRecords.length);
        }

        // Method 2: From Student.testResults array
        const student = await Student.findById(studentId).select('testResults classId');
        if (student && student.testResults && student.testResults.length > 0) {
            const tests = await Test.find({
                classId: student.classId,
                isActive: true
            }).select('_id');

            const testIds = new Set(tests.map(t => t._id.toString()));
            const validResults = student.testResults.filter(r => testIds.has(r.testId?.toString()));
            
            if (validResults.length > 0) {
                const avgPercentage = validResults.reduce((sum, r) => sum + (r.percentage || 0), 0) / validResults.length;
                return Math.round(avgPercentage);
            }
        }

        return 0;
    } catch (error) {
        console.error('Error calculating percentage for student:', studentId, error);
        return 0;
    }
};

// GET - Get principal comments
app.get('/principal-comments', authenticateToken, async (req, res) => {
    try {
        const { termId, sessionId, studentId, classId } = req.query;
        const query = {};

        if (termId) query.termId = termId;
        if (sessionId) query.sessionId = sessionId;
        if (studentId) query.studentId = studentId;

        const comments = await PrincipalComment.find(query)
            .populate('studentId', 'firstName lastName admissionNumber classId')
            .populate('termId', 'name')
            .populate('sessionId', 'name')
            .sort({ createdAt: -1 });

        let filteredComments = comments;
        if (classId) {
            filteredComments = comments.filter(c => {
                const studentClassId = c.studentId?.classId?._id?.toString() || c.studentId?.classId?.toString();
                return studentClassId === classId;
            });
        }

        res.json({ success: true, data: filteredComments });
    } catch (error) {
        console.error('Error fetching principal comments:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// GET - Get single principal comment
app.get('/principal-comments/:id', authenticateToken, async (req, res) => {
    try {
        const comment = await PrincipalComment.findById(req.params.id)
            .populate('studentId', 'firstName lastName admissionNumber classId')
            .populate('termId', 'name')
            .populate('sessionId', 'name');

        if (!comment) {
            return res.status(404).json({ success: false, message: 'Comment not found' });
        }

        res.json({ success: true, data: comment });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// POST - Create or update principal comment (manual)
app.post('/principal-comments', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        const { studentId, termId, sessionId, comment, classTeacherComment, percentage } = req.body;

        if (!studentId || !termId || !sessionId || !comment) {
            return res.status(400).json({ 
                success: false, 
                message: 'Student, Term, Session, and Comment are required.' 
            });
        }

        const existingComment = await PrincipalComment.findOne({
            studentId,
            termId,
            sessionId
        });

        let principalComment;
        if (existingComment) {
            existingComment.comment = comment;
            if (classTeacherComment !== undefined) existingComment.classTeacherComment = classTeacherComment;
            if (percentage !== undefined) existingComment.percentage = percentage;
            await existingComment.save();
            principalComment = existingComment;
        } else {
            principalComment = new PrincipalComment({
                studentId,
                termId,
                sessionId,
                comment,
                classTeacherComment: classTeacherComment || '',
                percentage: percentage || 0
            });
            await principalComment.save();
        }

        await principalComment.populate(['studentId', 'termId', 'sessionId']);

        res.status(201).json({ 
            success: true, 
            message: existingComment ? 'Comment updated successfully' : 'Comment created successfully',
            data: principalComment 
        });
    } catch (error) {
        console.error('Error saving principal comment:', error);
        if (error.code === 11000) {
            return res.status(400).json({ success: false, message: 'Comment already exists for this student and term.' });
        }
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// PUT - Update principal comment
app.put('/principal-comments/:id', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        const { comment } = req.body;

        if (!comment) {
            return res.status(400).json({ success: false, message: 'Comment text is required' });
        }

        const updatedComment = await PrincipalComment.findByIdAndUpdate(
            req.params.id,
            { comment },
            { new: true }
        ).populate('studentId', 'firstName lastName admissionNumber classId')
         .populate('termId', 'name')
         .populate('sessionId', 'name');

        if (!updatedComment) {
            return res.status(404).json({ success: false, message: 'Comment not found' });
        }

        res.json({
            success: true,
            data: updatedComment,
            message: 'Comment updated successfully'
        });
    } catch (error) {
        console.error('Error updating principal comment:', error);
        res.status(500).json({ success: false, message: 'Failed to update comment' });
    }
});

// POST - Generate auto comments based on percentage using fixed templates
app.post('/principal-comments/generate', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        const { termId, sessionId, classId, commentTemplates } = req.body;

        if (!termId || !sessionId) {
            return res.status(400).json({ 
                success: false, 
                message: 'Term and Session are required.' 
            });
        }

        // Get term/session info for class teacher comment lookup
        const term = await Term.findById(termId).select('name session');
        const session = await Session.findById(sessionId).select('name');
        const termName = term?.name;
        const sessionName = session?.name;

        // Build student query
        const studentQuery = {};
        if (classId) studentQuery.classId = classId;

                const students = await Student.find({ ...studentQuery, isDeleted: { $ne: true } })
            .select('_id firstName lastName admissionNumber classId')
            .sort({ lastName: 1, firstName: 1 });

        if (!students || students.length === 0) {
            return res.json({
                success: true,
                data: [],
                message: 'No students found for the selected filters'
            });
        }

        const generatedComments = [];

        for (const student of students) {
            // Calculate student's overall percentage
            const percentage = await calculateStudentPercentage(student._id, termId, sessionId);

            // Get fixed comment based on percentage
            const comment = getCommentForPercentage(percentage, commentTemplates);

            // Try to get class teacher comment (uses string fields, not ObjectIds)
            let classTeacherComment = '';
            if (student.classId && termName && sessionName) {
                try {
                    const ctComment = await ClassTeacherComment.findOne({
                        student_id: student._id,
                        class_id: student.classId,
                        term: termName,
                        session: sessionName,
                        isActive: true
                    });
                    if (ctComment) {
                        classTeacherComment = ctComment.comment;
                    }
                } catch (ctError) {
                    // Silently ignore if lookup fails
                }
            }

            // Upsert the principal comment
                     // Upsert the principal comment (Handle isActive to prevent Duplicate Key crash)
            let existingComment = await PrincipalComment.findOne({
                studentId: student._id,
                termId: termId,
                sessionId: sessionId
            });

            // If a comment exists but was soft-deleted, restore it instead of creating a new one
            if (existingComment && !existingComment.isActive) {
                existingComment.isActive = true;
            }

            let savedComment;

            if (existingComment) {
                existingComment.comment = comment;
                existingComment.percentage = percentage;
                if (classTeacherComment) existingComment.classTeacherComment = classTeacherComment;
                savedComment = await existingComment.save();
            } else {
                savedComment = await PrincipalComment.create({
                    studentId: student._id,
                    termId: termId,
                    sessionId: sessionId,
                    classId: student.classId,
                    comment: comment,
                    percentage: percentage,
                    classTeacherComment: classTeacherComment
                });
            }

            // Populate for response
            await savedComment.populate('studentId', 'firstName lastName admissionNumber');

            generatedComments.push({
                _id: savedComment._id,
                studentId: savedComment.studentId,
                termId: savedComment.termId,
                sessionId: savedComment.sessionId,
                classId: savedComment.classId,
                comment: savedComment.comment,
                percentage: savedComment.percentage,
                classTeacherComment: savedComment.classTeacherComment,
                createdAt: savedComment.createdAt
            });
        }

        console.log(`[PRINCIPAL COMMENTS] Generated comments for ${generatedComments.length} students`);

        res.json({
            success: true,
            data: generatedComments,
            message: `Generated comments for ${generatedComments.length} students`
        });

    } catch (error) {
        console.error('Error generating principal comments:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// DELETE - Delete principal comment
app.delete('/principal-comments/:id', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        await PrincipalComment.findByIdAndDelete(req.params.id);
        res.json({ success: true, message: 'Comment deleted successfully' });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// ===================================================================
// *** END OF PRINCIPAL COMMENTS ROUTES ***
// ===================================================================

// ===================================================================
// *** DIAGNOSTIC: CHECK CA ENTRIES ***
// ===================================================================
app.get('/debug/ca-entries', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Admin only.' });
        }

        const { teacherId, classId, subjectId, status } = req.query;

        // Get all terms and sessions for context
        const allTerms = await Term.find({ isActive: true }).sort({ startDate: -1 }).select('name status startDate endDate');
        const allSessions = await Session.find({ isActive: true }).sort({ name: -1 }).select('name');
        const activeTerm = await Term.findOne({ status: 'active', isActive: true });

        // Build query
        const query = {};
        if (teacherId) query.teacherId = teacherId;
        if (classId) query.classId = classId;
        if (subjectId) query.subjectId = subjectId;
        if (status) query.status = status;

        // Get CA entries grouped by term/session
        const entriesByTermSession = await ContinuousAssessment.aggregate([
            { $match: query },
            {
                $group: {
                    _id: {
                        termId: '$termId',
                        sessionId: '$sessionId',
                        status: '$status'
                    },
                    count: { $sum: 1 },
                    uniqueSubjects: { $addToSet: '$subjectId' },
                    uniqueStudents: { $addToSet: '$studentId' },
                    latestCreated: { $max: '$createdAt' },
                    latestUpdated: { $max: '$updatedAt' }
                }
            },
            { $sort: { latestUpdated: -1 } }
        ]);

        // Enrich with term/session names
        const enrichedEntries = await Promise.all(entriesByTermSession.map(async (entry) => {
            const term = entry._id.termId ? await Term.findById(entry._id.termId).select('name status') : null;
            const session = entry._id.sessionId ? await Session.findById(entry._id.sessionId).select('name') : null;

            return {
                termId: entry._id.termId,
                sessionId: entry._id.sessionId,
                status: entry._id.status,
                termName: term ? term.name : 'Unknown/Deleted',
                termStatus: term ? term.status : 'N/A',
                sessionName: session ? session.name : 'Unknown/Deleted',
                count: entry.count,
                uniqueSubjects: entry.uniqueSubjects ? entry.uniqueSubjects.length : 0,
                uniqueStudents: entry.uniqueStudents ? entry.uniqueStudents.length : 0,
                latestCreated: entry.latestCreated,
                latestUpdated: entry.latestUpdated
            };
        }));

        // Get total counts by status
        const statusCounts = await ContinuousAssessment.aggregate([
            { $match: query },
            {
                $group: {
                    _id: '$status',
                    count: { $sum: 1 }
                }
            }
        ]);

        res.json({
            success: true,
            data: {
                activeTerm: activeTerm ? {
                    id: activeTerm._id,
                    name: activeTerm.name,
                    status: activeTerm.status
                } : null,
                allTerms,
                allSessions,
                entriesByTermSession: enrichedEntries,
                statusCounts: statusCounts.reduce((acc, item) => {
                    acc[item._id] = item.count;
                    return acc;
                }, {})
            }
        });

    } catch (error) {
        console.error('[DEBUG CA ENTRIES] Error:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

app.post('/student/tests/:testId/add-questions', authenticateToken, async (req, res) => {
    try {
        const { questions } = req.body;

        if (!questions || !Array.isArray(questions) || questions.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'A valid array of questions must be provided in the request body.'
            });
        }

        const test = await Test.findById(req.params.testId);

        if (!test) {
            return res.status(404).json({
                success: false,
                message: 'Test not found.'
            });
        }

        test.questions.push(...questions);

        await test.save();

        console.log(`[STUDENT ADD-QUESTIONS] Added ${questions.length} questions to test ${test.title}`);

        res.status(200).json({
            success: true,
            message: 'Questions added successfully.',
            data: test
        });

    } catch (error) {
        console.error('[STUDENT ADD-QUESTIONS] Error adding questions to test:', error);
        res.status(500).json({
            success: false,
            message: 'Server Error',
            error: error.message
        });
    }
});

app.get('/diagnose/test-questions/:testId', authenticateToken, async (req, res) => {
    try {
        if (!['admin', 'teacher'].includes(req.user.role)) {
            return res.status(403).json({ success: false, message: 'Access denied. Admin or Teacher role required.' });
        }

        const testId = req.params.testId;

        const test = await Test.findById(testId).populate('questions');

        if (!test) {
            return res.status(404).json({ success: false, message: 'Test not found' });
        }

        const availableQuestions = await Question.find({
            classId: test.classId,
            subjectId: test.subjectId
        });

        const unlinkedQuestions = availableQuestions.filter(q =>
            !test.questions.some(tq => tq._id.toString() === q._id.toString())
        );

        const diagnosis = {
            testId: test._id,
            testTitle: test.title,
            linkedQuestionsCount: test.questions.length,
            availableQuestionsCount: availableQuestions.length,
            unlinkedQuestionsCount: unlinkedQuestions.length,
            classId: test.classId,
            subjectId: test.subjectId,
            unlinkedQuestions: unlinkedQuestions.map(q => ({
                id: q._id,
                questionText: q.questionText.substring(0, 100) + '...'
            }))
        };

        console.log(`[DIAGNOSE-TEST-QUESTIONS] Diagnosis for test ${test.title}:`, diagnosis);

        res.json({
            success: true,
            message: 'Diagnosis complete',
            data: diagnosis
        });

    } catch (error) {
        console.error('[DIAGNOSE-TEST-QUESTIONS] Error diagnosing test questions:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

app.get('/diagnose/student-tests', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'student' || process.env.NODE_ENV === 'production') {
            return res.status(403).json({ success: false, message: 'Access denied.' });
        }

        const studentId = req.user.id;
        console.log(`[DIAGNOSIS] Starting diagnosis for student ID: ${studentId}`);

        const student = await Student.findById(studentId);
        if (!student) {
            return res.status(404).json({ success: false, message: 'Student not found.' });
        }
        console.log(`[DIAGNOSIS] Student found: ${student.firstName} ${student.lastName}, ClassID: ${student.classId || 'NULL'}`);

        let studentClass = null;
        if (student.classId) {
            studentClass = await Class.findById(student.classId);
            console.log(`[DIAGNOSIS] Student's class found: ${studentClass ? studentClass.name : 'NULL'}`);
        } else {
            console.log(`[DIAGNOSIS] Student is NOT assigned to any class.`);
        }

        const now = new Date();
        const potentialTests = await Test.find({
            isActive: true,
            startDate: { $lte: now },
            endDate: { $gte: now }
        }).populate('classId subjectId createdBy');

        console.log(`[DIAGNOSIS] Found ${potentialTests.length} active tests in the date range.`);

        const analysis = {
            studentId: student._id,
            studentName: `${student.firstName} ${student.lastName}`,
            studentClassId: student.classId,
            studentClassName: studentClass ? studentClass.name : 'Not Assigned',
            totalActiveTests: potentialTests.length,
            matchingTests: [],
            nonMatchingTests: []
        };

        for (const test of potentialTests) {
            if (test.classId && student.classId && test.classId._id.toString() === student.classId.toString()) {
                analysis.matchingTests.push({
                    testId: test._id,
                    testTitle: test.title,
                    classId: test.classId._id,
                    className: test.classId.name
                });
            } else {
                analysis.nonMatchingTests.push({
                    testId: test._id,
                    testTitle: test.title,
                    testClassId: test.classId ? test.classId._id : 'NULL',
                    testClassName: test.classId ? test.classId.name : 'No Class Assigned'
                });
            }
        }

        console.log(`[DIAGNOSIS] Analysis Complete. Matching: ${analysis.matchingTests.length}, Non-Matching: ${analysis.nonMatchingTests.length}`);

        res.json({
            success: true,
            message: 'Diagnosis complete.',
            data: analysis
        });

    } catch (error) {
        console.error('[DIAGNOSIS] Error during diagnosis:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// ===================================================================
// *** ANALYTICS ROUTES ***
// ===================================================================

app.get('/api/classes/results', authenticateToken, isTeacherOrAdmin, async (req, res) => {
    try {
        console.log('[CLASSES RESULTS] Fetching classes with results');

        const classes = await Class.find({ isActive: true })
            .populate({
                path: 'subjects',
                select: 'name code',
                match: { isActive: true }
            })
            .populate({
                path: 'students',
                select: 'firstName lastName admissionNumber testResults',
                match: { isActive: true }
            })
            .sort({ name: 1, section: 1 });

        const classIds = classes.map(c => c._id);
        const tests = await Test.find({
            classId: { $in: classIds },
            isActive: true
        }).populate('subjectId', 'name code');

        const testsByClassAndSubject = {};
        tests.forEach(test => {
            const classId = test.classId.toString();
            const subjectId = test.subjectId._id.toString();

            if (!testsByClassAndSubject[classId]) {
                testsByClassAndSubject[classId] = {};
            }

            if (!testsByClassAndSubject[classId][subjectId]) {
                testsByClassAndSubject[classId][subjectId] = [];
            }

            testsByClassAndSubject[classId][subjectId].push(test);
        });

        const results = await Promise.all(classes.map(async (classData) => {
            const classResult = {
                classId: classData._id,
                className: classData.name,
                classLevel: classData.level,
                section: classData.section,
                totalStudents: classData.students.length,
                subjects: []
            };

            for (const subject of classData.subjects) {
                const subjectId = subject._id.toString();
                const classId = classData._id.toString();

                const classSubjectTests = testsByClassAndSubject[classId]?.[subjectId] || [];
                const testIds = classSubjectTests.map(t => t._id);

                const subjectResult = {
                    subjectId: subject._id,
                    subjectName: subject.name,
                    subjectCode: subject.code,
                    results: {
                        totalStudents: classData.students.length,
                        totalTestsTaken: 0,
                        averageScore: 0,
                        passRate: 0,
                        highestScore: 0,
                        lowestScore: 100,
                        gradeDistribution: { A: 0, B: 0, C: 0, D: 0, F: 0 }
                    },
                    students: []
                };

                let scores = [];
                let totalTestsTaken = 0;
                let passedCount = 0;

                for (const student of classData.students) {
                    const studentTests = student.testResults.filter(result =>
                        testIds.includes(result.testId)
                    );

                    if (studentTests.length > 0) {
                        const studentAverage = studentTests.reduce((sum, test) =>
                            sum + test.percentage, 0) / studentTests.length;

                        scores.push(studentAverage);
                        totalTestsTaken += studentTests.length;
                        passedCount += studentTests.filter(t => t.passed).length;

                        let grade = 'F';
                        if (studentAverage >= 90) grade = 'A';
                        else if (studentAverage >= 80) grade = 'B';
                        else if (studentAverage >= 70) grade = 'C';
                        else if (studentAverage >= 60) grade = 'D';

                        subjectResult.results.gradeDistribution[grade]++;

                        subjectResult.students.push({
                            studentId: student._id,
                            name: `${student.firstName} ${student.lastName}`,
                            admissionNumber: student.admissionNumber,
                            averageScore: Math.round(studentAverage * 100) / 100,
                            passed: studentAverage >= (classSubjectTests[0]?.passMark || 60),
                            testsTaken: studentTests.length
                        });
                    }
                }

                if (scores.length > 0) {
                    subjectResult.results = {
                        ...subjectResult.results,
                        totalTestsTaken,
                        averageScore: Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 100) / 100,
                        passRate: Math.round((passedCount / totalTestsTaken) * 100),
                        highestScore: Math.max(...scores),
                        lowestScore: Math.min(...scores)
                    };
                }

                classResult.subjects.push(subjectResult);
            }

            return classResult;
        }));

        console.log(`[CLASSES RESULTS] Returning results for ${results.length} classes`);
        res.json({
            success: true,
            data: results
        });
    } catch (error) {
        console.error('[CLASSES RESULTS] Error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

// Get detailed results for a specific class and subject
app.get('/api/classes/:classId/subjects/:subjectId/results', authenticateToken, isTeacherOrAdmin, async (req, res) => {
    try {
        const { classId, subjectId } = req.params;

        console.log(`[CLASS SUBJECT RESULTS] Fetching results for class ${classId} and subject ${subjectId}`);

        const classData = await Class.findById(classId)
            .populate('students', 'firstName lastName admissionNumber testResults')
            .populate('teacherId', 'firstName lastName');

        if (!classData) {
            return res.status(404).json({
                success: false,
                message: 'Class not found'
            });
        }

        const subject = await Subject.findById(subjectId);
        if (!subject) {
            return res.status(404).json({
                success: false,
                message: 'Subject not found'
            });
        }

        const tests = await Test.find({
            classId: classId,
            subjectId: subjectId,
            isActive: true
        }).sort({ startDate: -1 });

        const testIds = tests.map(test => test._id);

        const detailedResults = {
            classInfo: {
                classId: classData._id,
                className: classData.name,
                classLevel: classData.level,
                section: classData.section,
                teacher: classData.teacherId
            },
            subjectInfo: {
                subjectId: subject._id,
                subjectName: subject.name,
                subjectCode: subject.code
            },
            tests: [],
            summary: {
                totalStudents: classData.students.length,
                totalTests: tests.length,
                totalTestsTaken: 0,
                averageScore: 0,
                passRate: 0,
                highestScore: 0,
                lowestScore: 100,
                gradeDistribution: { A: 0, B: 0, C: 0, D: 0, F: 0 }
            },
            studentResults: []
        };

        let allScores = [];
        let totalTestsTaken = 0;
        let passedCount = 0;

        for (const test of tests) {
            const testResult = {
                testId: test._id,
                testTitle: test.title,
                startDate: test.startDate,
                endDate: test.endDate,
                duration: test.duration,
                passMark: test.passMark,
                results: {
                    totalTaken: 0,
                    averageScore: 0,
                    passRate: 0,
                    highestScore: 0,
                    lowestScore: 100
                },
                studentScores: []
            };

            let testScores = [];
            let testTakenCount = 0;
            let testPassedCount = 0;

            classData.students.forEach(student => {
                const studentTestResult = student.testResults.find(
                    result => result.testId.toString() === test._id.toString()
                );

                if (studentTestResult) {
                    testScores.push(studentTestResult.percentage);
                    testTakenCount++;
                    totalTestsTaken++;
                    if (studentTestResult.passed) {
                        testPassedCount++;
                        passedCount++;
                    }

                    testResult.studentScores.push({
                        studentId: student._id,
                        studentName: `${student.firstName} ${student.lastName}`,
                        admissionNumber: student.admissionNumber,
                        score: studentTestResult.score,
                        percentage: studentTestResult.percentage,
                        passed: studentTestResult.passed,
                        dateTaken: studentTestResult.date
                    });

                    if (studentTestResult.percentage >= 90) detailedResults.summary.gradeDistribution.A++;
                    else if (studentTestResult.percentage >= 80) detailedResults.summary.gradeDistribution.B++;
                    else if (studentTestResult.percentage >= 70) detailedResults.summary.gradeDistribution.C++;
                    else if (studentTestResult.percentage >= 60) detailedResults.summary.gradeDistribution.D++;
                    else detailedResults.summary.gradeDistribution.F++;
                }
            });

            if (testScores.length > 0) {
                testResult.results = {
                    totalTaken: testTakenCount,
                    averageScore: Math.round((testScores.reduce((a, b) => a + b, 0) / testScores.length) * 100) / 100,
                    passRate: Math.round((testPassedCount / testTakenCount) * 100),
                    highestScore: Math.max(...testScores),
                    lowestScore: Math.min(...testScores)
                };
            }

            detailedResults.tests.push(testResult);
            allScores = allScores.concat(testScores);
        }

        if (allScores.length > 0) {
            detailedResults.summary = {
                ...detailedResults.summary,
                totalTestsTaken,
                averageScore: Math.round((allScores.reduce((a, b) => a + b, 0) / allScores.length) * 100) / 100,
                passRate: Math.round((passedCount / totalTestsTaken) * 100),
                highestScore: Math.max(...allScores),
                lowestScore: Math.min(...allScores)
            };
        }

        console.log(`[CLASS SUBJECT RESULTS] Returning detailed results for class ${classId} and subject ${subjectId}`);
        res.json({
            success: true,
            data: detailedResults
        });
    } catch (error) {
        console.error('[CLASS SUBJECT RESULTS] Error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

// Get student performance across all subjects
app.get('/api/students/:studentId/performance', authenticateToken, async (req, res) => {
    try {
        const { studentId } = req.params;

        console.log(`[STUDENT PERFORMANCE] Fetching performance for student ${studentId}`);

        if (req.user.role === 'student' && req.user.id !== studentId) {
            return res.status(403).json({ success: false, message: 'Access denied' });
        }

        const student = await Student.findById(studentId)
            .populate('classId', 'name level section')
            .populate('testResults.testId', 'title subjectId duration passMark');

        if (!student) {
            return res.status(404).json({
                success: false,
                message: 'Student not found'
            });
        }

        const subjectPerformance = {};

        student.testResults.forEach(result => {
            if (result.testId && result.testId.subjectId) {
                const subjectId = result.testId.subjectId._id.toString();
                const subjectName = result.testId.subjectId.name;

                if (!subjectPerformance[subjectId]) {
                    subjectPerformance[subjectId] = {
                        subjectId: result.testId.subjectId._id,
                        subjectName: subjectName,
                        tests: [],
                        summary: {
                            totalTests: 0,
                            averageScore: 0,
                            passRate: 0,
                            highestScore: 0,
                            lowestScore: 100
                        }
                    };
                }

                subjectPerformance[subjectId].tests.push({
                    testId: result.testId._id,
                    testTitle: result.testId.title,
                    dateTaken: result.date,
                    score: result.score,
                    totalQuestions: result.totalQuestions,
                    percentage: result.percentage,
                    passed: result.passed
                });
            }
        });

        Object.keys(subjectPerformance).forEach(subjectId => {
            const subject = subjectPerformance[subjectId];
            const scores = subject.tests.map(t => t.percentage);
            const passedCount = subject.tests.filter(t => t.passed).length;

            subject.summary = {
                totalTests: subject.tests.length,
                averageScore: scores.length > 0 ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 100) / 100 : 0,
                passRate: scores.length > 0 ? Math.round((passedCount / scores.length) * 100) : 0,
                highestScore: scores.length > 0 ? Math.max(...scores) : 0,
                lowestScore: scores.length > 0 ? Math.min(...scores) : 100
            };
        });

        const performanceArray = Object.values(subjectPerformance);

        console.log(`[STUDENT PERFORMANCE] Returning performance for student ${studentId}`);
        res.json({
            success: true,
            data: {
                student: {
                    studentId: student._id,
                    firstName: student.firstName,
                    lastName: student.lastName,
                    admissionNumber: student.admissionNumber,
                    class: student.classId
                },
                subjectPerformance: performanceArray,
                overallSummary: {
                    totalTests: student.testResults.length,
                    averageScore: student.testResults.length > 0
                        ? Math.round((student.testResults.reduce((sum, result) => sum + result.percentage, 0) / student.testResults.length) * 100) / 100
                        : 0,
                    passRate: student.testResults.length > 0
                        ? Math.round((student.testResults.filter(r => r.passed).length / student.testResults.length) * 100)
                        : 0
                }
            }
        });
    } catch (error) {
        console.error('[STUDENT PERFORMANCE] Error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

// ===================================================================
// *** END OF ANALYTICS ROUTES ***
// ===================================================================

// ===================================================================
// *** GRADING HELPER FUNCTIONS ***
// ===================================================================

// Calculate grade based on grading system
const calculateGrade = async (score) => {
    try {
        let gradingSystem = await GradingSystem.findOne({ isDefault: true, isActive: true });
        
        if (!gradingSystem) {
            gradingSystem = await GradingSystem.findOne({ isActive: true });
        }
        
        if (!gradingSystem) {
            // Default grading if no system exists
            if (score >= 70) return { grade: 'A', remark: 'Excellent' };
            if (score >= 60) return { grade: 'B', remark: 'Very Good' };
            if (score >= 50) return { grade: 'C', remark: 'Good' };
            if (score >= 40) return { grade: 'D', remark: 'Fair' };
            return { grade: 'F', remark: 'Poor' };
        }
        
        const gradeEntry = gradingSystem.grades.find(g => 
            score >= g.minScore && score <= g.maxScore
        );
        
        return gradeEntry 
            ? { grade: gradeEntry.grade, remark: gradeEntry.remark || '' }
            : { grade: 'F', remark: 'Poor' };
    } catch (error) {
        console.error('Error calculating grade:', error);
        return { grade: 'F', remark: '' };
    }
};

// Generate principal comment based on average score
const generatePrincipalComment = (averageScore, studentName) => {
    if (averageScore >= 90) {
        return `${studentName} is an outstanding student who consistently demonstrates excellent academic performance. Keep up the exceptional work!`;
    } else if (averageScore >= 80) {
        return `${studentName} shows remarkable academic ability and dedication to studies. A very commendable performance indeed.`;
    } else if (averageScore >= 70) {
        return `${studentName} performs well above average and shows great potential. Continue to work hard and aim higher.`;
    } else if (averageScore >= 60) {
        return `${studentName} is a good student with satisfactory performance. With more dedication, excellence is achievable.`;
    } else if (averageScore >= 50) {
        return `${studentName} shows average performance. More focused effort and consistent study habits will lead to improvement.`;
    } else if (averageScore >= 40) {
        return `${studentName} needs to put in more effort to improve academic performance. Extra attention and tutoring are recommended.`;
    } else {
        return `${studentName}'s performance is below expectations. Serious intervention is needed to help the student improve.`;
    }
};

// ===================================================================
// *** SESSION ROUTES ***
// ===================================================================

// Get all sessions
app.get('/sessions', authenticateToken, async (req, res) => {
    try {
        const sessions = await Session.find({ isActive: true }).sort({ name: -1 });
        res.json({ success: true, data: sessions });
    } catch (error) {
        console.error('Error fetching sessions:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// Get single session
app.get('/sessions/:id', authenticateToken, async (req, res) => {
    try {
        const session = await Session.findById(req.params.id);
        if (!session) {
            return res.status(404).json({ success: false, message: 'Session not found' });
        }
        res.json({ success: true, data: session });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// Create session
app.post('/sessions', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        const { name, startDate, endDate } = req.body;

        if (!name || !startDate || !endDate) {
            return res.status(400).json({ success: false, message: 'Name, start date, and end date are required.' });
        }

        // Check for duplicate session name
        const existingSession = await Session.findOne({ name, isActive: true });
        if (existingSession) {
            return res.status(400).json({ success: false, message: 'Session with this name already exists.' });
        }

        const session = new Session({ name, startDate, endDate });
        await session.save();

        res.status(201).json({ success: true, message: 'Session created successfully', data: session });
    } catch (error) {
        console.error('Error creating session:', error);
        if (error.code === 11000) {
            return res.status(400).json({ success: false, message: 'Session with this name already exists.' });
        }
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// Update session
app.put('/sessions/:id', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        const { name, startDate, endDate, isActive } = req.body;

        const session = await Session.findById(req.params.id);
        if (!session) {
            return res.status(404).json({ success: false, message: 'Session not found' });
        }

        if (name && name !== session.name) {
            const existingSession = await Session.findOne({ name, _id: { $ne: req.params.id }, isActive: true });
            if (existingSession) {
                return res.status(400).json({ success: false, message: 'Session with this name already exists.' });
            }
        }

        const updateData = {};
        if (name) updateData.name = name;
        if (startDate) updateData.startDate = startDate;
        if (endDate) updateData.endDate = endDate;
        if (typeof isActive === 'boolean') updateData.isActive = isActive;

        const updatedSession = await Session.findByIdAndUpdate(
            req.params.id,
            updateData,
            { new: true, runValidators: true }
        );

        res.json({ success: true, message: 'Session updated successfully', data: updatedSession });
    } catch (error) {
        console.error('Error updating session:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// Delete session (soft delete)
app.delete('/sessions/:id', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        const session = await Session.findById(req.params.id);
        if (!session) {
            return res.status(404).json({ success: false, message: 'Session not found' });
        }

        // Check if there are active terms in this session
        const activeTerms = await Term.countDocuments({ session: req.params.id, isActive: true });
        if (activeTerms > 0) {
            return res.status(400).json({ 
                success: false, 
                message: 'Cannot delete session with active terms. Please delete or complete all terms first.' 
            });
        }

        await Session.findByIdAndUpdate(req.params.id, { isActive: false });
        res.json({ success: true, message: 'Session deleted successfully' });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// ===================================================================
// *** TERM ROUTES ***
// ===================================================================

// Get all terms
app.get('/terms', authenticateToken, async (req, res) => {
    try {
        const { sessionId, status } = req.query;
        const query = { isActive: true };

        if (sessionId) query.session = sessionId;
        if (status) query.status = status;

        const terms = await Term.find(query)
            .populate('session', 'name')
            .sort({ startDate: -1 });

        res.json({ success: true, data: terms });
    } catch (error) {
        console.error('Error fetching terms:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// Get active term
app.get('/terms/active', authenticateToken, async (req, res) => {
    try {
        const activeTerm = await Term.findOne({ status: 'active', isActive: true })
            .populate('session', 'name');

        if (!activeTerm) {
            return res.status(404).json({ success: false, message: 'No active term found' });
        }

        res.json({ success: true, data: activeTerm });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// Get single term
app.get('/terms/:id', authenticateToken, async (req, res) => {
    try {
        const term = await Term.findById(req.params.id).populate('session', 'name');
        if (!term) {
            return res.status(404).json({ success: false, message: 'Term not found' });
        }
        res.json({ success: true, data: term });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// Create term
app.post('/terms', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        const { name, session, startDate, endDate, nextTermBegins } = req.body;

        if (!name || !session || !startDate || !endDate) {
            return res.status(400).json({ success: false, message: 'Name, session, start date, and end date are required.' });
        }

        // Validate session exists
        const sessionExists = await Session.findById(session);
        if (!sessionExists) {
            return res.status(404).json({ success: false, message: 'Session not found.' });
        }

        // Check for duplicate term in same session
        const existingTerm = await Term.findOne({ name, session, isActive: true });
        if (existingTerm) {
            return res.status(400).json({ success: false, message: `${name} already exists for this session.` });
        }

        const term = new Term({ name, session, startDate, endDate, nextTermBegins });
        await term.save();

        await term.populate('session', 'name');

        res.status(201).json({ success: true, message: 'Term created successfully', data: term });
    } catch (error) {
        console.error('Error creating term:', error);
        if (error.code === 11000) {
            return res.status(400).json({ success: false, message: 'This term already exists for this session.' });
        }
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// Update term
app.put('/terms/:id', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        const { name, session, startDate, endDate, nextTermBegins, status, isActive } = req.body;

        const term = await Term.findById(req.params.id);
        if (!term) {
            return res.status(404).json({ success: false, message: 'Term not found' });
        }

        // If changing status to active, deactivate other active terms
        if (status === 'active' && term.status !== 'active') {
            await Term.updateMany({ status: 'active', _id: { $ne: req.params.id } }, { status: 'upcoming' });
        }

        const updateData = {};
        if (name) updateData.name = name;
        if (session) updateData.session = session;
        if (startDate) updateData.startDate = startDate;
        if (endDate) updateData.endDate = endDate;
        if (nextTermBegins !== undefined) updateData.nextTermBegins = nextTermBegins;
        if (status) updateData.status = status;
        if (typeof isActive === 'boolean') updateData.isActive = isActive;

        const updatedTerm = await Term.findByIdAndUpdate(
            req.params.id,
            updateData,
            { new: true, runValidators: true }
        ).populate('session', 'name');

        res.json({ success: true, message: 'Term updated successfully', data: updatedTerm });
    } catch (error) {
        console.error('Error updating term:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// Delete term (soft delete)
app.delete('/terms/:id', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        const term = await Term.findById(req.params.id);
        if (!term) {
            return res.status(404).json({ success: false, message: 'Term not found' });
        }

        // Check if there are assessments for this term
        const assessmentsCount = await ContinuousAssessment.countDocuments({ termId: req.params.id });
        if (assessmentsCount > 0) {
            return res.status(400).json({ 
                success: false, 
                message: 'Cannot delete term with existing student assessments.' 
            });
        }

        await Term.findByIdAndUpdate(req.params.id, { isActive: false });
        res.json({ success: true, message: 'Term deleted successfully' });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// ===================================================================
// *** GRADING SYSTEM ROUTES ***
// ===================================================================

// Get all grading systems
app.get('/grading-systems', authenticateToken, async (req, res) => {
    try {
        const gradingSystems = await GradingSystem.find({ isActive: true });
        res.json({ success: true, data: gradingSystems });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// Get default grading system
app.get('/grading-systems/default', authenticateToken, async (req, res) => {
    try {
        let gradingSystem = await GradingSystem.findOne({ isDefault: true, isActive: true });
        
        if (!gradingSystem) {
            gradingSystem = await GradingSystem.findOne({ isActive: true });
        }

        if (!gradingSystem) {
            return res.status(404).json({ success: false, message: 'No grading system found' });
        }

        res.json({ success: true, data: gradingSystem });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// Create grading system
app.post('/grading-systems', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        const { name, grades, isDefault } = req.body;

        if (!name || !grades || !Array.isArray(grades) || grades.length === 0) {
            return res.status(400).json({ success: false, message: 'Name and at least one grade are required.' });
        }

        // Validate grades
        for (const grade of grades) {
            if (!grade.grade || grade.minScore === undefined || grade.maxScore === undefined) {
                return res.status(400).json({ success: false, message: 'Each grade must have grade letter, minScore, and maxScore.' });
            }
            if (grade.minScore < 0 || grade.maxScore > 100 || grade.minScore > grade.maxScore) {
                return res.status(400).json({ success: false, message: 'Invalid score range. Scores must be between 0 and 100.' });
            }
        }

        // If setting as default, remove default from others
        if (isDefault) {
            await GradingSystem.updateMany({}, { isDefault: false });
        }

        const gradingSystem = new GradingSystem({ name, grades, isDefault: isDefault || false });
        await gradingSystem.save();

        res.status(201).json({ success: true, message: 'Grading system created successfully', data: gradingSystem });
    } catch (error) {
        console.error('Error creating grading system:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// Update grading system
app.put('/grading-systems/:id', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        const { name, grades, isDefault, isActive } = req.body;

        if (isDefault) {
            await GradingSystem.updateMany({ _id: { $ne: req.params.id } }, { isDefault: false });
        }

        const updateData = {};
        if (name) updateData.name = name;
        if (grades) updateData.grades = grades;
        if (typeof isDefault === 'boolean') updateData.isDefault = isDefault;
        if (typeof isActive === 'boolean') updateData.isActive = isActive;

        const updatedGradingSystem = await GradingSystem.findByIdAndUpdate(
            req.params.id,
            updateData,
            { new: true, runValidators: true }
        );

        if (!updatedGradingSystem) {
            return res.status(404).json({ success: false, message: 'Grading system not found' });
        }

        res.json({ success: true, message: 'Grading system updated successfully', data: updatedGradingSystem });
    } catch (error) {
        console.error('Error updating grading system:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// Delete grading system
app.delete('/grading-systems/:id', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        const gradingSystem = await GradingSystem.findById(req.params.id);
        if (!gradingSystem) {
            return res.status(404).json({ success: false, message: 'Grading system not found' });
        }

        if (gradingSystem.isDefault) {
            return res.status(400).json({ success: false, message: 'Cannot delete the default grading system. Set another as default first.' });
        }

        await GradingSystem.findByIdAndUpdate(req.params.id, { isActive: false });
        res.json({ success: true, message: 'Grading system deleted successfully' });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// ===================================================================
// *** CONTINUOUS ASSESSMENT (CA) ROUTES ***
// ===================================================================

// Get CA for a class/subject/term/session
app.get('/continuous-assessments', authenticateToken, async (req, res) => {
    try {
        const { classId, subjectId, termId, sessionId, studentId, teacherId, status } = req.query;
        const query = { isActive: true };

        if (classId) query.classId = classId;
        if (subjectId) query.subjectId = subjectId;
        if (termId) query.termId = termId;
        if (sessionId) query.sessionId = sessionId;
        if (studentId) query.studentId = studentId;
        if (teacherId) query.teacherId = teacherId;
        if (status) query.status = status;

        // For teachers, only show their assessments
        if (req.user.role === 'teacher') {
            query.teacherId = req.user.id;
        }

        const assessments = await ContinuousAssessment.find(query)
            .populate('studentId', 'firstName lastName admissionNumber')
            .populate('classId', 'name level section')
            .populate('subjectId', 'name code')
            .populate('termId', 'name')
            .populate('sessionId', 'name')
            .populate('teacherId', 'firstName lastName')
            .populate('approvedBy', 'name')
            .sort({ createdAt: -1 });

        res.json({ success: true, data: assessments });
    } catch (error) {
        console.error('Error fetching continuous assessments:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// Get single CA
app.get('/continuous-assessments/:id', authenticateToken, async (req, res) => {
    try {
        const assessment = await ContinuousAssessment.findById(req.params.id)
            .populate('studentId', 'firstName lastName admissionNumber')
            .populate('classId', 'name level section')
            .populate('subjectId', 'name code')
            .populate('termId', 'name')
            .populate('sessionId', 'name')
            .populate('teacherId', 'firstName lastName');

        if (!assessment) {
            return res.status(404).json({ success: false, message: 'Assessment not found' });
        }

        res.json({ success: true, data: assessment });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// Create or update CA for a student
// ===================================================================
// *** TEACHER CA UPLOAD ROUTES (Assignment-Protected) ***
// ===================================================================

// GET - Classes and subjects teacher can upload CA for
app.get('/teacher/ca/eligible', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'teacher') {
            return res.status(403).json({ success: false, message: 'Access denied. Teacher role required.' });
        }

        const assignments = await TeacherAssignment.find({
            teacher_id: req.user.id,
            isActive: true
        })
            .populate('class_id', 'name level section session')
            .populate('subject_id', 'name code');

        if (assignments.length === 0) {
            return res.json({
                success: true,
                data: [],
                message: 'No class-subject assignments found. Contact admin for assignment.'
            });
        }

        // Group by class for easier frontend display
        const groupedByClass = {};

        for (const assignment of assignments) {
            const classId = assignment.class_id._id.toString();

            if (!groupedByClass[classId]) {
                groupedByClass[classId] = {
                    classId: assignment.class_id._id,
                    className: assignment.class_id.name,
                    classLevel: assignment.class_id.level,
                    classSection: assignment.class_id.section,
                    classSession: assignment.class_id.session,
                    subjects: []
                };
            }

            groupedByClass[classId].subjects.push({
                subjectId: assignment.subject_id._id,
                subjectName: assignment.subject_id.name,
                subjectCode: assignment.subject_id.code,
                assignmentId: assignment._id
            });
        }

        const result = Object.values(groupedByClass);

        res.json({
            success: true,
            data: result,
            message: `Found ${result.length} class(es) with ${assignments.length} subject assignment(s)`
        });
    } catch (error) {
        console.error('[TEACHER CA ELIGIBLE] Error:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// GET - Students in a class for CA upload (teacher's assigned class only)
app.get('/teacher/ca/:classId/:subjectId/students', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'teacher') {
            return res.status(403).json({ success: false, message: 'Access denied. Teacher role required.' });
        }

        const { classId, subjectId } = req.params;
        const { termId, sessionId } = req.query;

        // ========== CRITICAL: Verify teacher assignment ==========
        const assignment = await TeacherAssignment.findOne({
            teacher_id: req.user.id,
            class_id: classId,
            subject_id: subjectId,
            isActive: true
        });

        if (!assignment) {
            return res.status(403).json({ 
                success: false, 
                message: 'Access denied. You are not assigned to this class and subject combination.' 
            });
        }

        // Get students in the class
                const students = await Student.find({ classId, isDeleted: { $ne: true } })
            .select('firstName lastName admissionNumber gender')
            .sort({ lastName: 1, firstName: 1 });

        if (students.length === 0) {
            return res.json({
                success: true,
                data: [],
                classInfo: null,
                subjectInfo: null,
                message: 'No students found in this class.'
            });
        }

        // Get class and subject details
        const classInfo = await Class.findById(classId).select('name level section session');
        const subjectInfo = await Subject.findById(subjectId).select('name code');

        // Determine term and session
        let term, session;

        if (termId) {
            term = await Term.findById(termId);
        }
        if (!term) {
            term = await Term.findOne({ status: 'active', isActive: true });
        }
        if (!term) {
            term = await Term.findOne({ isActive: true }).sort({ startDate: -1 });
        }

        if (sessionId) {
            session = await Session.findById(sessionId);
        }
        if (!session && term) {
            session = term.session ? await Session.findById(term.session) : null;
        }
        if (!session) {
            session = await Session.findOne({ isActive: true }).sort({ name: -1 });
        }

        // Get existing CA records for these students
        const studentIds = students.map(s => s._id);
        const existingCA = await ContinuousAssessment.find({
            studentId: { $in: studentIds },
            classId,
            subjectId,
            termId: term ? term._id : null,
            sessionId: session ? session._id : null
        });

        // Create a map for quick lookup
        const caMap = {};
        existingCA.forEach(ca => {
            caMap[ca.studentId.toString()] = ca;
        });

        // Combine student data with existing CA
        const studentsWithCA = students.map(student => {
            const existing = caMap[student._id.toString()];
            return {
                studentId: student._id,
                firstName: student.firstName,
                lastName: student.lastName,
                admissionNumber: student.admissionNumber,
                gender: student.gender,
                existingCA: existing ? {
                    id: existing._id,
                    testScore: existing.testScore,
                    noteTakingScore: existing.noteTakingScore,
                    assignmentScore: existing.assignmentScore,
                    totalCA: existing.totalCA,
                    examScore: existing.examScore,
                    totalScore: existing.totalScore,
                    grade: existing.grade,
                    remark: existing.remark,
                    status: existing.status
                } : null
            };
        });

        res.json({
            success: true,
            data: studentsWithCA,
            classInfo,
            subjectInfo,
            termInfo: term ? {
                id: term._id,
                name: term.name,
                status: term.status
            } : null,
            sessionInfo: session ? {
                id: session._id,
                name: session.name
            } : null,
            stats: {
                totalStudents: students.length,
                withExistingCA: existingCA.length,
                withoutCA: students.length - existingCA.length
            }
        });
    } catch (error) {
        console.error('[TEACHER CA STUDENTS] Error:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// POST - Upload CA for single student (assignment-protected)
app.post('/teacher/ca/upload', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'teacher') {
            return res.status(403).json({ success: false, message: 'Access denied. Teacher role required.' });
        }

        const { 
            studentId, classId, subjectId, termId, sessionId,
            testScore, noteTakingScore, assignmentScore, examScore 
        } = req.body;

        if (!studentId || !classId || !subjectId || !termId || !sessionId) {
            return res.status(400).json({ 
                success: false, 
                message: 'Student, Class, Subject, Term, and Session are required.' 
            });
        }

        // ========== CRITICAL: Verify teacher assignment ==========
        const assignment = await TeacherAssignment.findOne({
            teacher_id: req.user.id,
            class_id: classId,
            subject_id: subjectId,
            isActive: true
        });

        if (!assignment) {
            return res.status(403).json({ 
                success: false, 
                message: 'Access denied. You are not assigned to this class and subject combination.' 
            });
        }

        // Validate student is in this class
        const student = await Student.findOne({ _id: studentId, classId });
        if (!student) {
            return res.status(404).json({ 
                success: false, 
                message: 'Student not found or not enrolled in this class.' 
            });
        }

        // Validate and clamp scores
        const validateScore = (score, max) => {
            if (score === undefined || score === null) return 0;
            return Math.min(Math.max(Number(score) || 0, 0), max);
        };

        const validatedTestScore = validateScore(testScore, 20);
        const validatedNoteScore = validateScore(noteTakingScore, 10);
        const validatedAssignmentScore = validateScore(assignmentScore, 10);
        const validatedExamScore = validateScore(examScore, 60);

        // Calculate totals
        const totalCA = validatedTestScore + validatedNoteScore + validatedAssignmentScore;
        const totalScore = totalCA + validatedExamScore;

        // Calculate grade
        const { grade, remark } = await calculateGrade(totalScore);

        // Check for existing CA (upsert)
        const existingCA = await ContinuousAssessment.findOne({
            studentId,
            subjectId,
            termId,
            sessionId
        });

        // Prevent modifying approved CA
        if (existingCA && existingCA.status === 'approved') {
            return res.status(400).json({ 
                success: false, 
                message: 'Cannot modify approved assessment. Contact admin to make changes.' 
            });
        }

        let assessment;
        if (existingCA) {
            existingCA.testScore = validatedTestScore;
            existingCA.noteTakingScore = validatedNoteScore;
            existingCA.assignmentScore = validatedAssignmentScore;
            existingCA.totalCA = totalCA;
            existingCA.examScore = validatedExamScore;
            existingCA.totalScore = totalScore;
            existingCA.grade = grade;
            existingCA.remark = remark;
            existingCA.teacherId = req.user.id;
            existingCA.classId = classId;
            existingCA.status = 'draft'; // Reset to draft if modifying

            await existingCA.save();
            assessment = existingCA;
        } else {
            assessment = new ContinuousAssessment({
                studentId,
                classId,
                subjectId,
                termId,
                sessionId,
                teacherId: req.user.id,
                testScore: validatedTestScore,
                noteTakingScore: validatedNoteScore,
                assignmentScore: validatedAssignmentScore,
                totalCA,
                examScore: validatedExamScore,
                totalScore,
                grade,
                remark,
                status: 'draft'
            });
            await assessment.save();
        }

        await assessment.populate(['studentId', 'classId', 'subjectId', 'termId', 'sessionId']);

        res.status(200).json({ 
            success: true, 
            message: existingCA ? 'CA updated successfully' : 'CA uploaded successfully',
            data: assessment 
        });
    } catch (error) {
        console.error('[TEACHER CA UPLOAD] Error:', error);
        if (error.code === 11000) {
            return res.status(400).json({ success: false, message: 'CA already exists for this student and subject.' });
        }
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// ===================================================================
// *** SCHOOL OPEN DAYS ROUTES ***
// ===================================================================

// GET - Get school open days for a term/session
app.get('/attendance/school-open-days', authenticateToken, async (req, res) => {
    try {
        const { term_id, session_id } = req.query;

        if (!term_id || !session_id) {
            return res.status(400).json({
                success: false,
                message: 'term_id and session_id are required'
            });
        }

        // Validate ObjectId format
        if (!mongoose.Types.ObjectId.isValid(term_id)) {
            return res.status(400).json({ success: false, message: 'Invalid term_id format.' });
        }
        if (!mongoose.Types.ObjectId.isValid(session_id)) {
            return res.status(400).json({ success: false, message: 'Invalid session_id format.' });
        }

        const record = await SchoolOpenDays.findOne({
            term_id: term_id,
            session_id: session_id
        });

        if (!record) {
            return res.json({
                success: true,
                data: { 
                    times_open: 0, 
                    term_id: term_id, 
                    session_id: session_id 
                }
            });
        }

        res.json({
            success: true,
            data: {
                id: record._id,
                times_open: record.times_open,
                term_id: record.term_id,
                session_id: record.session_id,
                created_at: record.createdAt,
                updated_at: record.updatedAt
            }
        });
    } catch (error) {
        console.error('[SCHOOL OPEN DAYS] Error fetching:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// POST - Create or update school open days (upsert)
app.post('/attendance/school-open-days', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        const { term_id, session_id, times_open } = req.body;

        if (!term_id || !session_id || times_open === undefined) {
            return res.status(400).json({
                success: false,
                message: 'term_id, session_id, and times_open are required'
            });
        }

        // Validate ObjectId format
        if (!mongoose.Types.ObjectId.isValid(term_id)) {
            return res.status(400).json({ success: false, message: 'Invalid term_id format.' });
        }
        if (!mongoose.Types.ObjectId.isValid(session_id)) {
            return res.status(400).json({ success: false, message: 'Invalid session_id format.' });
        }

        if (times_open < 0) {
            return res.status(400).json({ success: false, message: 'times_open cannot be negative' });
        }

        if (!Number.isInteger(times_open)) {
            return res.status(400).json({ success: false, message: 'times_open must be a whole number' });
        }

        // Validate term and session exist
        const [termExists, sessionExists] = await Promise.all([
            Term.findById(term_id),
            Session.findById(session_id)
        ]);

        if (!termExists) {
            return res.status(404).json({ success: false, message: 'Term not found.' });
        }
        if (!sessionExists) {
            return res.status(404).json({ success: false, message: 'Session not found.' });
        }

        // Upsert: create or update
        const record = await SchoolOpenDays.findOneAndUpdate(
            { term_id: term_id, session_id: session_id },
            { times_open: times_open },
            { new: true, upsert: true, runValidators: true }
        );

        console.log(`[SCHOOL OPEN DAYS] Set to ${times_open} days for term ${term_id}, session ${session_id}`);

        res.status(201).json({
            success: true,
            message: 'School open days set successfully',
            data: {
                id: record._id,
                times_open: record.times_open,
                term_id: record.term_id,
                session_id: record.session_id,
                created_at: record.createdAt,
                updated_at: record.updatedAt
            }
        });
    } catch (error) {
        console.error('[SCHOOL OPEN DAYS] Error creating/updating:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// PUT - Update school open days (supports increment)
app.put('/attendance/school-open-days', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        const { term_id, session_id, times_open, increment } = req.body;

        if (!term_id || !session_id) {
            return res.status(400).json({
                success: false,
                message: 'term_id and session_id are required'
            });
        }

        // Validate ObjectId format
        if (!mongoose.Types.ObjectId.isValid(term_id)) {
            return res.status(400).json({ success: false, message: 'Invalid term_id format.' });
        }
        if (!mongoose.Types.ObjectId.isValid(session_id)) {
            return res.status(400).json({ success: false, message: 'Invalid session_id format.' });
        }

        let record;

        if (increment) {
            // Increment existing value by 1
            record = await SchoolOpenDays.findOneAndUpdate(
                { term_id: term_id, session_id: session_id },
                { $inc: { times_open: 1 } },
                { new: true, upsert: true }
            );

            console.log(`[SCHOOL OPEN DAYS] Incremented to ${record.times_open} days`);
        } else if (times_open !== undefined) {
            // Set specific value
            if (times_open < 0) {
                return res.status(400).json({ success: false, message: 'times_open cannot be negative' });
            }

            record = await SchoolOpenDays.findOneAndUpdate(
                { term_id: term_id, session_id: session_id },
                { times_open: times_open },
                { new: true, upsert: true, runValidators: true }
            );

            console.log(`[SCHOOL OPEN DAYS] Set to ${times_open} days`);
        } else {
            return res.status(400).json({
                success: false,
                message: 'Either times_open or increment must be provided'
            });
        }

        res.json({
            success: true,
            message: 'School open days updated successfully',
            data: {
                id: record._id,
                times_open: record.times_open,
                term_id: record.term_id,
                session_id: record.session_id,
                created_at: record.createdAt,
                updated_at: record.updatedAt
            }
        });
    } catch (error) {
        console.error('[SCHOOL OPEN DAYS] Error updating:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// DELETE - Delete school open days record
app.delete('/attendance/school-open-days', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        const { term_id, session_id } = req.query;

        if (!term_id || !session_id) {
            return res.status(400).json({
                success: false,
                message: 'term_id and session_id are required'
            });
        }

        // Validate ObjectId format
        if (!mongoose.Types.ObjectId.isValid(term_id)) {
            return res.status(400).json({ success: false, message: 'Invalid term_id format.' });
        }
        if (!mongoose.Types.ObjectId.isValid(session_id)) {
            return res.status(400).json({ success: false, message: 'Invalid session_id format.' });
        }

        const result = await SchoolOpenDays.findOneAndDelete({
            term_id: term_id,
            session_id: session_id
        });

        if (!result) {
            return res.status(404).json({ success: false, message: 'Record not found' });
        }

        console.log(`[SCHOOL OPEN DAYS] Deleted record for term ${term_id}, session ${session_id}`);

        res.json({
            success: true,
            message: 'School open days deleted successfully'
        });
    } catch (error) {
        console.error('[SCHOOL OPEN DAYS] Error deleting:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// ===================================================================
// *** END OF SCHOOL OPEN DAYS ROUTES ***
// ===================================================================

// PUT - Submit CA for approval (teacher's own assessments only)
app.put('/teacher/ca/submit/:classId/:subjectId', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'teacher') {
            return res.status(403).json({ success: false, message: 'Access denied. Teacher role required.' });
        }

        const { classId, subjectId } = req.params;
        const { termId, sessionId } = req.body;

        // ========== CRITICAL: Verify teacher assignment ==========
        const assignment = await TeacherAssignment.findOne({
            teacher_id: req.user.id,
            class_id: classId,
            subject_id: subjectId,
            isActive: true
        });

        if (!assignment) {
            return res.status(403).json({ 
                success: false, 
                message: 'Access denied. You are not assigned to this class and subject combination.' 
            });
        }

        const query = {
            teacherId: req.user.id,
            classId,
            subjectId,
            status: 'draft'
        };

        if (termId) query.termId = termId;
        if (sessionId) query.sessionId = sessionId;

        const result = await ContinuousAssessment.updateMany(query, { 
            status: 'submitted',
            $set: { status: 'submitted' }
        });

        res.json({ 
            success: true, 
            message: `${result.modifiedCount} assessment(s) submitted for approval`,
            data: {
                submitted: result.modifiedCount
            }
        });
    } catch (error) {
        console.error('[TEACHER CA SUBMIT] Error:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// ===================================================================
// *** STUDENT ATTENDANCE COUNTS ROUTE ***
// ===================================================================
// ===================================================================
// *** ATTENDANCE INPUT & COUNTS ROUTES ***
// ===================================================================

// POST - Create or update (upsert) attendance for a single student
app.post('/attendance', authenticateToken, async (req, res) => {
    try {
        if (!['admin', 'teacher'].includes(req.user.role)) {
            return res.status(403).json({ success: false, message: 'Access denied.' });
        }

        const { student_id, class_id, term, session, times_present, teacher_id } = req.body;

        if (!student_id || !class_id || !term || !session || times_present === undefined) {
            return res.status(400).json({ 
                success: false, 
                message: 'Student ID, Class ID, Term, Session, and Times Present are required.' 
            });
        }

        const validTimesPresent = Math.max(0, parseInt(times_present, 10) || 0);

        // Verify teacher is the class teacher if role is teacher
        if (req.user.role === 'teacher') {
            const classData = await Class.findById(class_id);
            if (!classData || classData.teacherId.toString() !== req.user.id.toString()) {
                return res.status(403).json({ 
                    success: false, 
                    message: 'Access denied. You are not the class teacher for this class.' 
                });
            }
        }

        // Upsert: Create or update the attendance record
        const record = await Attendance.findOneAndUpdate(
            { 
                student_id: student_id, 
                class_id: class_id, 
                term: term, 
                session: session 
            },
            { 
                times_present: validTimesPresent,
                teacher_id: teacher_id || req.user.id
            },
            { new: true, upsert: true, runValidators: true }
        );

        res.json({ 
            success: true, 
            message: 'Attendance saved successfully', 
            data: record 
        });
    } catch (error) {
        console.error('[ATTENDANCE UPSERT] Error:', error);
        if (error.code === 11000) {
            return res.status(400).json({ success: false, message: 'Attendance record already exists for this student/term/session.' });
        }
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
});

// GET - Get attendance counts per student for a class (used by MyStudents component)
app.get('/attendance/class/:classId/student-counts', authenticateToken, async (req, res) => {
    try {
        const { classId } = req.params;
        const { term, session } = req.query;

        if (!mongoose.Types.ObjectId.isValid(classId)) {
            return res.status(400).json({ 
                success: false, 
                message: 'Valid class ID is required' 
            });
        }

        const filter = { class_id: new mongoose.Types.ObjectId(classId) };
        if (term) filter.term = term;
        if (session) filter.session = session;

        // Aggregate attendance by student - sum times_present
        const attendanceCounts = await Attendance.aggregate([
            { $match: filter },
            {
                $group: {
                    _id: '$student_id',
                    times_present: { $sum: { $ifNull: ['$times_present', 0] } }
                }
            },
            {
                $project: {
                    student_id: '$_id',
                    times_present: 1,
                    _id: 0
                }
            }
        ]);

        // Also get school open days for context
        let schoolOpenDays = null;
        if (term && session) {
            try {
                const termDoc = await Term.findOne({ name: term, isActive: true });
                const sessionDoc = await Session.findOne({ name: session, isActive: true });

                if (termDoc && sessionDoc) {
                    const openDaysRecord = await SchoolOpenDays.findOne({
                        term_id: termDoc._id,
                        session_id: sessionDoc._id
                    });
                    if (openDaysRecord) {
                        schoolOpenDays = openDaysRecord.times_open;
                    }
                }
            } catch (openDaysError) {
                console.log('Could not fetch school open days:', openDaysError.message);
            }
        }

        res.json({ 
            success: true, 
            data: attendanceCounts,
            schoolOpenDays: schoolOpenDays
        });
    } catch (error) {
        console.error('Error fetching student attendance counts:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Failed to fetch attendance counts' 
        });
    }
});
app.get('/attendance/class/:classId/student-counts', authenticateToken, async (req, res) => {
    try {
        const { classId } = req.params;
        const { term, session } = req.query;

        if (!mongoose.Types.ObjectId.isValid(classId)) {
            return res.status(400).json({ 
                success: false, 
                message: 'Valid class ID is required' 
            });
        }

        // Build filter - matching by string names for term/session
        const filter = { class_id: new mongoose.Types.ObjectId(classId) };
        if (term) filter.term = term;
        if (session) filter.session = session;

        // Aggregate attendance by student - sum times_present
        const attendanceCounts = await Attendance.aggregate([
            { $match: filter },
            {
                $group: {
                    _id: '$student_id',
                    times_present: { $sum: { $ifNull: ['$times_present', 0] } }
                }
            },
            {
                $project: {
                    student_id: '$_id',
                    times_present: 1,
                    _id: 0
                }
            }
        ]);

        // Also get school open days for context (if available)
        let schoolOpenDays = null;
        if (term && session) {
            try {
                const termDoc = await Term.findOne({ name: term, isActive: true });
                const sessionDoc = await Session.findOne({ name: session, isActive: true });

                if (termDoc && sessionDoc) {
                    const openDaysRecord = await SchoolOpenDays.findOne({
                        term_id: termDoc._id,
                        session_id: sessionDoc._id
                    });
                    if (openDaysRecord) {
                        schoolOpenDays = openDaysRecord.times_open;
                    }
                }
            } catch (openDaysError) {
                // Don't fail the whole request if school open days lookup fails
                console.log('Could not fetch school open days:', openDaysError.message);
            }
        }

        res.json({ 
            success: true, 
            data: attendanceCounts,
            schoolOpenDays: schoolOpenDays
        });
    } catch (error) {
        console.error('Error fetching student attendance counts:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Failed to fetch attendance counts' 
        });
    }
});
// ===================================================================
// *** END OF STUDENT ATTENDANCE COUNTS ROUTE ***
// ===================================================================


// DELETE - Delete draft CA (teacher's own only)
app.delete('/teacher/ca/:id', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'teacher') {
            return res.status(403).json({ success: false, message: 'Access denied. Teacher role required.' });
        }

        const assessment = await ContinuousAssessment.findById(req.params.id);
        
        if (!assessment) {
            return res.status(404).json({ success: false, message: 'Assessment not found.' });
        }

        // Verify ownership
        if (assessment.teacherId.toString() !== req.user.id) {
            return res.status(403).json({ success: false, message: 'You can only delete your own assessments.' });
        }

        // Cannot delete approved assessments
        if (assessment.status === 'approved') {
            return res.status(400).json({ 
                success: false, 
                message: 'Cannot delete approved assessment. Contact admin.' 
            });
        }

        await ContinuousAssessment.findByIdAndDelete(req.params.id);

        res.json({ 
            success: true, 
            message: 'Assessment deleted successfully' 
        });
    } catch (error) {
        console.error('[TEACHER CA DELETE] Error:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});
// ===================================================================
// *** REPORT CARD STATUS ROUTES ***
// ===================================================================

// GET - Get report card readiness status for ALL classes at once
// This replaces individual API calls per class card (N+1 problem fix)
app.get('/report-cards/status', authenticateToken, async (req, res) => {
    try {
        const { termId } = req.query;

        if (!termId) {
            return res.status(400).json({ 
                success: false, 
                message: 'termId is required' 
            });
        }

        if (!mongoose.Types.ObjectId.isValid(termId)) {
            return res.status(400).json({ 
                success: false, 
                message: 'Invalid termId format' 
            });
        }

        // Get term with session
        const term = await Term.findById(termId).populate('session', 'name');
        if (!term) {
            return res.status(404).json({ 
                success: false, 
                message: 'Term not found' 
            });
        }

        const session = term.session;
        if (!session) {
            return res.status(400).json({ 
                success: false, 
                message: 'Term has no session assigned' 
            });
        }

        const termName = term.name;
        const sessionName = session.name;

        // Get all active classes
        const classes = await Class.find({ isActive: true }).select('_id');
        const classIds = classes.map(c => c._id);

        // PARALLEL QUERIES - Much faster than N individual calls
        const [classTeacherComments, teacherComments] = await Promise.all([
            // Class Teacher Comments - uses string term/session
            ClassTeacherComment.aggregate([
                { 
                    $match: { 
                        class_id: { $in: classIds },
                        term: termName,
                        session: sessionName,
                        isActive: true
                    } 
                },
                { 
                    $group: {
                        _id: '$class_id',
                        count: { $sum: 1 }
                    }
                }
            ]),

            // Teacher Comments - uses ObjectId termId/sessionId
            TeacherComment.aggregate([
                { 
                    $match: { 
                        classId: { $in: classIds },
                        termId: new mongoose.Types.ObjectId(termId),
                        sessionId: session._id,
                        isActive: true
                    } 
                },
                { 
                    $group: {
                        _id: '$classId',
                        totalComments: { $sum: 1 },
                        uniqueSubjects: { $addToSet: '$subjectId' }
                    }
                }
            ])
        ]);

        // Build status map
        const statusMap = {};

        // Initialize all classes with 0 counts
        classIds.forEach(classId => {
            statusMap[classId.toString()] = {
                classTeacherCommentCount: 0,
                teacherCommentCount: 0,
                uniqueSubjectsCount: 0
            };
        });

        // Add class teacher comment counts
        classTeacherComments.forEach(item => {
            const classId = item._id.toString();
            if (statusMap[classId]) {
                statusMap[classId].classTeacherCommentCount = item.count;
            }
        });

        // Add teacher comment counts
        teacherComments.forEach(item => {
            const classId = item._id.toString();
            if (statusMap[classId]) {
                statusMap[classId].teacherCommentCount = item.totalComments;
                statusMap[classId].uniqueSubjectsCount = item.uniqueSubjects 
                    ? item.uniqueSubjects.length 
                    : 0;
            }
        });

        console.log(`[REPORT CARD STATUS] Fetched status for ${classIds.length} classes, term: ${termName}`);

        res.json({
            success: true,
            data: statusMap,
            meta: {
                termId: termId,
                termName: termName,
                sessionName: sessionName,
                totalClasses: classIds.length,
                classesWithClassTeacherComments: classTeacherComments.length,
                classesWithTeacherComments: teacherComments.length
            }
        });
    } catch (error) {
        console.error('[REPORT CARD STATUS] Error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Internal server error', 
            error: error.message 
        });
    }
});

// GET - Get complete report card data for one or more classes
// Used by the print view to render report cards
app.get('/report-cards/print-data', authenticateToken, async (req, res) => {
    try {
        const { termId, classIds } = req.query;

        if (!termId) {
            return res.status(400).json({ 
                success: false, 
                message: 'termId is required' 
            });
        }

        if (!classIds) {
            return res.status(400).json({ 
                success: false, 
                message: 'classIds is required (comma-separated)' 
            });
        }

        // Parse and validate class IDs
        const parsedClassIds = classIds.split(',').filter(id => {
            return mongoose.Types.ObjectId.isValid(id.trim());
        }).map(id => new mongoose.Types.ObjectId(id.trim()));

        if (parsedClassIds.length === 0) {
            return res.status(400).json({ 
                success: false, 
                message: 'No valid class IDs provided' 
            });
        }

        if (!mongoose.Types.ObjectId.isValid(termId)) {
            return res.status(400).json({ 
                success: false, 
                message: 'Invalid termId format' 
            });
        }

        // Get term with session
        const term = await Term.findById(termId).populate('session', 'name');
        if (!term) {
            return res.status(404).json({ 
                success: false, 
                message: 'Term not found' 
            });
        }

        const session = term.session;
        if (!session) {
            return res.status(400).json({ 
                success: false, 
                message: 'Term has no session assigned' 
            });
        }

        const termName = term.name;
        const sessionName = session.name;

        // Get all classes with their info
        const classes = await Class.find({ 
            _id: { $in: parsedClassIds } 
        })
            .populate('teacherId', 'firstName lastName')
            .populate('subjects', 'name code')
            .sort({ name: 1, section: 1 });

        if (classes.length === 0) {
            return res.status(404).json({ 
                success: false, 
                message: 'No classes found' 
            });
        }

        // Get all students in these classes
              const students = await Student.find({ 
            classId: { $in: parsedClassIds },
            isDeleted: { $ne: true }
        })
            .select('firstName lastName admissionNumber gender classId')
            .sort({ lastName: 1, firstName: 1 });

        const studentIds = students.map(s => s._id);

        // PARALLEL DATA FETCHING - All at once for speed
        const [
            assessments,
            teacherComments,
            classTeacherComments,
            principalComments,
            attendanceData,
            schoolOpenDays
        ] = await Promise.all([
            // Continuous Assessments (scores/grades)
            ContinuousAssessment.find({
                studentId: { $in: studentIds },
                termId: new mongoose.Types.ObjectId(termId),
                sessionId: session._id,
                status: 'approved'
            })
                .populate('subjectId', 'name code')
                .populate('teacherId', 'firstName lastName'),

            // Teacher Comments (subject remarks)
            TeacherComment.find({
                studentId: { $in: studentIds },
                termId: new mongoose.Types.ObjectId(termId),
                sessionId: session._id,
                status: 'approved'
            })
                .populate('subjectId', 'name code')
                .populate('teacherId', 'firstName lastName'),

            // Class Teacher Comments
            ClassTeacherComment.find({
                student_id: { $in: studentIds },
                term: termName,
                session: sessionName,
                isActive: true
            })
                .populate('student_id', 'firstName lastName admissionNumber')
                .populate('class_id', 'name level section')
                .populate('teacher_id', 'firstName lastName'),

            // Principal Comments
            PrincipalComment.find({
                studentId: { $in: studentIds },
                termId: new mongoose.Types.ObjectId(termId),
                sessionId: session._id,
                isActive: true
            })
                .populate('studentId', 'firstName lastName admissionNumber'),

            // Attendance data
            Attendance.find({
                student_id: { $in: studentIds },
                term: termName,
                session: sessionName
            }),

            // School open days for this term/session
            SchoolOpenDays.findOne({
                term_id: new mongoose.Types.ObjectId(termId),
                session_id: session._id
            })
        ]);

        // Build lookup maps for O(1) access
        const classMap = {};
        classes.forEach(c => { classMap[c._id.toString()] = c; });

        const assessmentMap = {}; // key: studentId-subjectId
        assessments.forEach(a => {
            const key = `${a.studentId}-${a.subjectId}`;
            assessmentMap[key] = a;
        });

        const teacherCommentMap = {}; // key: studentId-subjectId
        teacherComments.forEach(tc => {
            const key = `${tc.studentId}-${tc.subjectId}`;
            teacherCommentMap[key] = tc;
        });

        const classTeacherCommentMap = {}; // key: studentId
        classTeacherComments.forEach(ctc => {
            const studentId = ctc.student_id?._id?.toString() || ctc.student_id?.toString();
            if (studentId) {
                classTeacherCommentMap[studentId] = ctc;
            }
        });

        const principalCommentMap = {}; // key: studentId
        principalComments.forEach(pc => {
            const studentId = pc.studentId?._id?.toString() || pc.studentId?.toString();
            if (studentId) {
                principalCommentMap[studentId] = pc;
            }
        });

        const attendanceMap = {}; // key: studentId
        attendanceData.forEach(att => {
            const studentId = att.student_id?.toString();
            if (studentId) {
                attendanceMap[studentId] = att.times_present || 0;
            }
        });

        const timesOpen = schoolOpenDays?.times_open || 0;

        // Build student report cards
        const studentReports = [];

        // Group students by class for position calculation
        const classStudentAverages = {};

        students.forEach(student => {
            const classId = student.classId.toString();
            if (!classStudentAverages[classId]) {
                classStudentAverages[classId] = [];
            }

            // Get all assessments for this student
            const studentAssessments = assessments.filter(
                a => a.studentId.toString() === student._id.toString()
            );

            // Calculate average
            const totalScore = studentAssessments.reduce((sum, a) => sum + a.totalScore, 0);
            const average = studentAssessments.length > 0 
                ? totalScore / studentAssessments.length 
                : 0;

            classStudentAverages[classId].push({
                studentId: student._id.toString(),
                average
            });
        });

        // Calculate positions within each class
        Object.keys(classStudentAverages).forEach(classId => {
            const sorted = classStudentAverages[classId].sort((a, b) => b.average - a.average);
            const positionMap = {};
            sorted.forEach((item, index) => {
                positionMap[item.studentId] = index + 1;
            });
            classStudentAverages[classId].positionMap = positionMap;
            classStudentAverages[classId].totalInClass = sorted.length;
        });

        // Build final report cards
        students.forEach(student => {
            const classId = student.classId.toString();
            const classData = classMap[classId];
            const studentId = student._id.toString();

            // Get assessments for this student
            const studentAssessments = assessments.filter(
                a => a.studentId.toString() === studentId
            );

            // Build subjects array with scores and comments
            const subjects = studentAssessments.map(a => {
                const subjectId = a.subjectId?._id?.toString() || a.subjectId?.toString();
                const commentKey = `${studentId}-${subjectId}`;
                const teacherComment = teacherCommentMap[commentKey];

                return {
                    subjectId: a.subjectId?._id,
                    subjectName: a.subjectId?.name || 'Unknown',
                    subjectCode: a.subjectId?.code || '',
                    teacherName: a.teacherId 
                        ? `${a.teacherId.firstName} ${a.teacherId.lastName}` 
                        : '',
                    testScore: a.testScore || 0,
                    noteTakingScore: a.noteTakingScore || 0,
                    assignmentScore: a.assignmentScore || 0,
                    totalCA: a.totalCA || 0,
                    examScore: a.examScore || 0,
                    totalScore: a.totalScore || 0,
                    grade: a.grade || '',
                    remark: a.remark || '',
                    teacherComment: teacherComment?.comment || '',
                    effortRating: teacherComment?.effortRating || '',
                    behaviourRating: teacherComment?.behaviourRating || ''
                };
            }).sort((a, b) => a.subjectName.localeCompare(b.subjectName));

            // Calculate totals and average
            const totalScore = studentAssessments.reduce((sum, a) => sum + a.totalScore, 0);
            const averageScore = studentAssessments.length > 0 
                ? Math.round(totalScore / studentAssessments.length * 100) / 100 
                : 0;

            // Get position
            const positionMap = classStudentAverages[classId]?.positionMap || {};
            const position = positionMap[studentId] || 0;
            const totalInClass = classStudentAverages[classId]?.totalInClass || 0;

            // Get class teacher comment
            const classTeacherComment = classTeacherCommentMap[studentId];

            // Get principal comment
            const principalComment = principalCommentMap[studentId];

            // Get attendance
            const timesPresent = attendanceMap[studentId] || 0;

            studentReports.push({
                student: {
                    _id: student._id,
                    firstName: student.firstName,
                    lastName: student.lastName,
                    admissionNumber: student.admissionNumber,
                    gender: student.gender
                },
                class: {
                    _id: classData._id,
                    name: classData.name,
                    level: classData.level,
                    section: classData.section,
                    classTeacher: classData.teacherId 
                        ? `${classData.teacherId.firstName} ${classData.teacherId.lastName}` 
                        : ''
                },
                subjects,
                statistics: {
                    totalSubjects: subjects.length,
                    totalScore,
                    averageScore,
                    position,
                    totalInClass
                },
                attendance: {
                    timesPresent,
                    timesOpen,
                    percentage: timesOpen > 0 
                        ? Math.round((timesPresent / timesOpen) * 100) 
                        : 0
                },
                classTeacherComment: classTeacherComment?.comment || '',
                principalComment: principalComment?.comment || '',
                term: {
                    _id: term._id,
                    name: term.name,
                    nextTermBegins: term.nextTermBegins
                },
                session: {
                    _id: session._id,
                    name: session.name
                }
            });
        });

        // Group by class for organized output
        const reportsByClass = {};
        studentReports.forEach(report => {
            const classId = report.class._id.toString();
            if (!reportsByClass[classId]) {
                reportsByClass[classId] = {
                    classInfo: report.class,
                    students: []
                };
            }
            reportsByClass[classId].students.push(report);
        });

        console.log(`[REPORT CARD PRINT] Generated ${studentReports.length} report cards for ${classes.length} classes`);

        res.json({
            success: true,
            data: {
                term: {
                    _id: term._id,
                    name: term.name,
                    nextTermBegins: term.nextTermBegins
                },
                session: {
                    _id: session._id,
                    name: session.name
                },
                classes: Object.values(reportsByClass),
                allStudents: studentReports,
                meta: {
                    totalClasses: classes.length,
                    totalStudents: studentReports.length,
                    generatedAt: new Date().toISOString()
                }
            }
        });
    } catch (error) {
        console.error('[REPORT CARD PRINT DATA] Error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Internal server error', 
            error: error.message 
        });
    }
});

// GET - Get single student's complete report card (for individual printing)
app.get('/report-cards/student-print/:studentId', authenticateToken, async (req, res) => {
    try {
        const { studentId } = req.params;
        const { termId, sessionId } = req.query;

        if (!mongoose.Types.ObjectId.isValid(studentId)) {
            return res.status(400).json({ 
                success: false, 
                message: 'Invalid student ID format' 
            });
        }

        const student = await Student.findById(studentId)
            .populate('classId', 'name level section teacherId');

        if (!student) {
            return res.status(404).json({ 
                success: false, 
                message: 'Student not found' 
            });
        }

        // Get term
        let term;
        if (termId) {
            term = await Term.findById(termId).populate('session', 'name');
        } else {
            term = await Term.findOne({ status: 'active', isActive: true }).populate('session', 'name');
        }

        if (!term) {
            term = await Term.findOne({ isActive: true }).sort({ startDate: -1 }).populate('session', 'name');
        }

        if (!term) {
            return res.status(404).json({ 
                success: false, 
                message: 'No term found' 
            });
        }

        const session = sessionId 
            ? await Session.findById(sessionId) 
            : term.session;

        if (!session) {
            return res.status(404).json({ 
                success: false, 
                message: 'No session found' 
            });
        }

        const termName = term.name;
        const sessionName = session.name;

        // Parallel fetch all data
        const [
            assessments,
            teacherComments,
            classTeacherComment,
            principalComment,
            attendance,
            schoolOpenDays
        ] = await Promise.all([
            ContinuousAssessment.find({
                studentId,
                termId: term._id,
                sessionId: session._id,
                status: 'approved'
            }).populate('subjectId', 'name code').populate('teacherId', 'firstName lastName'),

            TeacherComment.find({
                studentId,
                termId: term._id,
                sessionId: session._id,
                status: 'approved'
            }).populate('subjectId', 'name code').populate('teacherId', 'firstName lastName'),

            ClassTeacherComment.findOne({
                student_id: studentId,
                term: termName,
                session: sessionName,
                isActive: true
            }).populate('teacher_id', 'firstName lastName'),

            PrincipalComment.findOne({
                studentId,
                termId: term._id,
                sessionId: session._id,
                isActive: true
            }),

            Attendance.findOne({
                student_id: studentId,
                term: termName,
                session: sessionName
            }),

            SchoolOpenDays.findOne({
                term_id: term._id,
                session_id: session._id
            })
        ]);

        // Build subjects array
        const subjects = assessments.map(a => {
            const subjectId = a.subjectId?._id?.toString();
            const comment = teacherComments.find(
                tc => tc.subjectId?._id?.toString() === subjectId
            );

            return {
                subjectId: a.subjectId?._id,
                subjectName: a.subjectId?.name || 'Unknown',
                subjectCode: a.subjectId?.code || '',
                teacherName: a.teacherId 
                    ? `${a.teacherId.firstName} ${a.teacherId.lastName}` 
                    : '',
                testScore: a.testScore || 0,
                noteTakingScore: a.noteTakingScore || 0,
                assignmentScore: a.assignmentScore || 0,
                totalCA: a.totalCA || 0,
                examScore: a.examScore || 0,
                totalScore: a.totalScore || 0,
                grade: a.grade || '',
                remark: a.remark || '',
                teacherComment: comment?.comment || '',
                effortRating: comment?.effortRating || '',
                behaviourRating: comment?.behaviourRating || ''
            };
        }).sort((a, b) => a.subjectName.localeCompare(b.subjectName));

        // Calculate position in class
        const classStudents = await Student.find({ classId: student.classId }).select('_id');
        const classStudentIds = classStudents.map(s => s._id);

        const allClassAssessments = await ContinuousAssessment.find({
            studentId: { $in: classStudentIds },
            termId: term._id,
            sessionId: session._id,
            status: 'approved'
        });

        const studentAverages = {};
        allClassAssessments.forEach(a => {
            if (!studentAverages[a.studentId]) {
                studentAverages[a.studentId] = { total: 0, count: 0 };
            }
            studentAverages[a.studentId].total += a.totalScore;
            studentAverages[a.studentId].count++;
        });

        const classAverages = Object.entries(studentAverages)
            .map(([id, data]) => ({
                studentId: id,
                average: data.count > 0 ? data.total / data.count : 0
            }))
            .sort((a, b) => b.average - a.average);

        const position = classAverages.findIndex(
            a => a.studentId.toString() === studentId
        ) + 1;

        // Calculate totals
        const totalScore = assessments.reduce((sum, a) => sum + a.totalScore, 0);
        const averageScore = assessments.length > 0 
            ? Math.round(totalScore / assessments.length * 100) / 100 
            : 0;

        const timesPresent = attendance?.times_present || 0;
        const timesOpen = schoolOpenDays?.times_open || 0;

        res.json({
            success: true,
            data: {
                student: {
                    _id: student._id,
                    firstName: student.firstName,
                    lastName: student.lastName,
                    admissionNumber: student.admissionNumber,
                    gender: student.gender,
                    class: student.classId
                },
                term: {
                    _id: term._id,
                    name: term.name,
                    nextTermBegins: term.nextTermBegins
                },
                session: {
                    _id: session._id,
                    name: session.name
                },
                subjects,
                statistics: {
                    totalSubjects: subjects.length,
                    totalScore,
                    averageScore,
                    position,
                    totalInClass: classAverages.length
                },
                attendance: {
                    timesPresent,
                    timesOpen,
                    percentage: timesOpen > 0 
                        ? Math.round((timesPresent / timesOpen) * 100) 
                        : 0
                },
                classTeacherComment: classTeacherComment?.comment || '',
                classTeacherName: classTeacherComment?.teacher_id 
                    ? `${classTeacherComment.teacher_id.firstName} ${classTeacherComment.teacher_id.lastName}` 
                    : (student.classId?.teacherId 
                        ? `${student.classId.teacherId.firstName} ${student.classId.teacherId.lastName}` 
                        : ''),
                principalComment: principalComment?.comment || ''
            }
        });
    } catch (error) {
        console.error('[REPORT CARD STUDENT PRINT] Error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Internal server error', 
            error: error.message 
        });
    }
});


// Bulk create/update CA for multiple students
app.post('/continuous-assessments/bulk', authenticateToken, async (req, res) => {
    try {
        if (!['admin', 'teacher'].includes(req.user.role)) {
            return res.status(403).json({ success: false, message: 'Access denied.' });
        }

        const { classId, subjectId, termId, sessionId, assessments } = req.body;

        if (!classId || !subjectId || !termId || !sessionId || !assessments || !Array.isArray(assessments)) {
            return res.status(400).json({ 
                success: false, 
                message: 'Class, Subject, Term, Session, and assessments array are required.' 
            });
        }

        let teacherId = req.user.id;
        if (req.user.role === 'teacher') {
            teacherId = req.user.id;
        }

        const validateScore = (score, max) => {
            if (score === undefined || score === null) return 0;
            return Math.min(Math.max(Number(score) || 0, 0), max);
        };

        const results = [];
        const errors = [];

        for (const item of assessments) {
            try {
                const { studentId, testScore, noteTakingScore, assignmentScore, examScore } = item;

                if (!studentId) {
                    errors.push({ studentId: 'missing', message: 'Student ID is required' });
                    continue;
                }

                const validatedTestScore = validateScore(testScore, 20);
                const validatedNoteScore = validateScore(noteTakingScore, 10);
                const validatedAssignmentScore = validateScore(assignmentScore, 10);
                const validatedExamScore = validateScore(examScore, 60);

                const totalCA = validatedTestScore + validatedNoteScore + validatedAssignmentScore;
                const totalScore = totalCA + validatedExamScore;
                const { grade, remark } = await calculateGrade(totalScore);

                const existingAssessment = await ContinuousAssessment.findOne({
                    studentId,
                    subjectId,
                    termId,
                    sessionId
                });

                if (existingAssessment) {
                    existingAssessment.testScore = validatedTestScore;
                    existingAssessment.noteTakingScore = validatedNoteScore;
                    existingAssessment.assignmentScore = validatedAssignmentScore;
                    existingAssessment.totalCA = totalCA;
                    existingAssessment.examScore = validatedExamScore;
                    existingAssessment.totalScore = totalScore;
                    existingAssessment.grade = grade;
                    existingAssessment.remark = remark;
                    existingAssessment.teacherId = teacherId;
                    existingAssessment.classId = classId;
                    await existingAssessment.save();
                    results.push({ studentId, action: 'updated', totalScore, grade });
                } else {
                    const assessment = new ContinuousAssessment({
                        studentId,
                        classId,
                        subjectId,
                        termId,
                        sessionId,
                        teacherId,
                        testScore: validatedTestScore,
                        noteTakingScore: validatedNoteScore,
                        assignmentScore: validatedAssignmentScore,
                        totalCA,
                        examScore: validatedExamScore,
                        totalScore,
                        grade,
                        remark
                    });
                    await assessment.save();
                    results.push({ studentId, action: 'created', totalScore, grade });
                }
            } catch (error) {
                errors.push({ studentId: item.studentId, message: error.message });
            }
        }

        res.json({
            success: true,
            message: `Processed ${results.length} assessments`,
            data: {
                results,
                errors: errors.length > 0 ? errors : undefined
            }
        });
    } catch (error) {
        console.error('Error bulk creating assessments:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});



// ===================================================================
// *** TEACHER CA UPLOAD ROUTES (Assignment-Protected) ***
// ===================================================================

// GET - Classes and subjects teacher can upload CA fo
// POST /teacher/ca/push-test-results/:testId
// Push test results as CA test scores (out of 20)
// POST /teacher/ca/push-test-results/:testId
// Push test results as CA test scores OR exam scores
app.post('/teacher/ca/push-test-results/:testId', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'teacher') {
            return res.status(403).json({ success: false, message: 'Access denied. Teacher role required.' });
        }

        const { testId } = req.params;
        const { 
            classId, subjectId, termId, sessionId, 
            assessments, pushType, overwriteTestScore 
        } = req.body;
        const teacherId = req.user.id;

        if (!classId || !subjectId || !termId || !sessionId || !assessments) {
            return res.status(400).json({
                success: false,
                message: 'classId, subjectId, termId, sessionId, and assessments are required'
            });
        }

        if (!assessments || !Array.isArray(assessments) || assessments.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'Assessments array is required and must not be empty'
            });
        }

        // Verify teacher assignment
        const assignment = await TeacherAssignment.findOne({
            teacher_id: teacherId,
            class_id: classId,
            subject_id: subjectId,
            isActive: true
        });

        if (!assignment) {
            return res.status(403).json({
                success: false,
                message: 'Access denied. You are not assigned to this class and subject combination.'
            });
        }

        // Verify test exists
        const test = await Test.findById(testId);
        if (!test) {
            return res.status(404).json({ success: false, message: 'Test not found' });
        }

        // Get students for validation
        const classStudents = await Student.find({ classId }).select('_id');
        const classStudentIds = new Set(classStudents.map(s => s._id.toString()));

        const validateScore = (score, max) => {
            if (score === undefined || score === null) return 0;
            return Math.min(Math.max(Number(score) || 0, 0), max);
        };

        let created = 0, updated = 0, skipped = 0;
        const errors = [];

        for (const item of assessments) {
            try {
                if (!item.studentId) {
                    errors.push({ studentId: 'missing', message: 'Student ID is required' });
                    continue;
                }

                if (!classStudentIds.has(item.studentId.toString())) {
                    errors.push({ studentId: item.studentId, message: 'Student not in this class' });
                    skipped++;
                    continue;
                }

                // Skip approved records
                const existingApproved = await ContinuousAssessment.findOne({
                    studentId: item.studentId,
                    classId, subjectId, termId, sessionId,
                    status: 'approved'
                });

                if (existingApproved) {
                    skipped++;
                    continue;
                }

                const existingCA = await ContinuousAssessment.findOne({
                    studentId: item.studentId,
                    classId, subjectId, termId, sessionId
                });

                // ──────────────────────────────────────
                // TEST MODE: Set CA test score (/20)
                // ──────────────────────────────────────
                if (pushType === 'test') {
                    const newTestScore = validateScore(item.testScore, 20);

                    if (existingCA) {
                        if (overwriteTestScore) {
                            existingCA.testScore = newTestScore;
                        } else if (item.testScoreOnly) {
                            if (!existingCA.testScore || existingCA.testScore === 0) {
                                existingCA.testScore = newTestScore;
                            }
                        } else {
                            existingCA.testScore = newTestScore;
                            if (item.noteTakingScore !== undefined) existingCA.noteTakingScore = validateScore(item.noteTakingScore, 10);
                            if (item.assignmentScore !== undefined) existingCA.assignmentScore = validateScore(item.assignmentScore, 10);
                            if (item.examScore !== undefined) existingCA.examScore = validateScore(item.examScore, 60);
                        }
                        existingCA.totalCA = (existingCA.testScore || 0) + (existingCA.noteTakingScore || 0) + (existingCA.assignmentScore || 0);
                        existingCA.totalScore = existingCA.totalCA + (existingCA.examScore || 0);
                        const { grade, remark } = await calculateGrade(existingCA.totalScore);
                        existingCA.grade = grade;
                        existingCA.remark = remark;
                        existingCA.status = 'draft';
                        await existingCA.save();
                        updated++;
                    } else {
                        const vNote = validateScore(item.noteTakingScore, 10);
                        const vAssign = validateScore(item.assignmentScore, 10);
                        const vExam = validateScore(item.examScore, 60);
                        const totalCA = newTestScore + vNote + vAssign;
                        const totalScore = totalCA + vExam;
                        const { grade, remark } = await calculateGrade(totalScore);

                        await ContinuousAssessment.create({
                            studentId: item.studentId,
                            classId, subjectId, termId, sessionId, teacherId,
                            testScore: newTestScore,
                            noteTakingScore: vNote,
                            assignmentScore: vAssign,
                            totalCA, examScore: vExam, totalScore,
                            grade, remark, status: 'draft',
                            sourceTestId: testId
                        });
                        created++;
                    }
                }

                // ──────────────────────────────────────
                // EXAM MODE: Add converted score to exam
                // ──────────────────────────────────────
                else if (pushType === 'exam') {
                    const increment = validateScore(item.examScoreIncrement, 20);

                    if (existingCA) {
                        // SUM increment onto existing exam score, cap at 60
                        existingCA.examScore = Math.min((existingCA.examScore || 0) + increment, 60);
                        existingCA.totalCA = (existingCA.testScore || 0) + (existingCA.noteTakingScore || 0) + (existingCA.assignmentScore || 0);
                        existingCA.totalScore = existingCA.totalCA + existingCA.examScore;
                        const { grade, remark } = await calculateGrade(existingCA.totalScore);
                        existingCA.grade = grade;
                        existingCA.remark = remark;
                        existingCA.status = 'draft';
                        await existingCA.save();
                        updated++;
                    } else {
                        // No existing record — create with just the exam increment
                        const totalScore = increment;
                        const { grade, remark } = await calculateGrade(totalScore);

                        await ContinuousAssessment.create({
                            studentId: item.studentId,
                            classId, subjectId, termId, sessionId, teacherId,
                            testScore: 0,
                            noteTakingScore: 0,
                            assignmentScore: 0,
                            totalCA: 0,
                            examScore: Math.min(increment, 60),
                            totalScore, grade, remark,
                            status: 'draft',
                            sourceTestId: testId
                        });
                        created++;
                    }
                }

                // ──────────────────────────────────────
                // FALLBACK: Treat as test mode
                // ──────────────────────────────────────
                else {
                    const newTestScore = validateScore(item.testScore, 20);

                    if (existingCA) {
                        if (!existingCA.testScore || existingCA.testScore === 0) {
                            existingCA.testScore = newTestScore;
                        }
                        existingCA.totalCA = (existingCA.testScore || 0) + (existingCA.noteTakingScore || 0) + (existingCA.assignmentScore || 0);
                        existingCA.totalScore = existingCA.totalCA + (existingCA.examScore || 0);
                        const { grade, remark } = await calculateGrade(existingCA.totalScore);
                        existingCA.grade = grade;
                        existingCA.remark = remark;
                        existingCA.status = 'draft';
                        await existingCA.save();
                        updated++;
                    } else {
                        const totalScore = newTestScore;
                        const { grade, remark } = await calculateGrade(totalScore);

                        await ContinuousAssessment.create({
                            studentId: item.studentId,
                            classId, subjectId, termId, sessionId, teacherId,
                            testScore: newTestScore,
                            noteTakingScore: 0, assignmentScore: 0,
                            totalCA: 0, examScore: 0,
                            totalScore, grade, remark,
                            status: 'draft',
                            sourceTestId: testId
                        });
                        created++;
                    }
                }

            } catch (err) {
                errors.push({ studentId: item.studentId, message: err.message });
            }
        }

        const pushLabel = pushType === 'exam' ? 'Exam' : 'CA Test';

        console.log(`[PUSH ${pushLabel.toUpperCase()}] Test: ${testId}, Teacher: ${teacherId}, Created: ${created}, Updated: ${updated}, Skipped: ${skipped}`);

        res.json({
            success: true,
            message: `Test results pushed as ${pushLabel} successfully`,
            data: {
                summary: { created, updated, skipped, errors: errors.length },
                errors: errors.length > 0 ? errors : undefined
            }
        });

    } catch (error) {
        console.error('[PUSH TEST RESULTS] Error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to push test results',
            error: error.message
        });
    }
});

// GET - Teacher's own CA submissions and their status - FIXED
app.get('/teacher-ca/submissions', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'teacher') {
            return res.status(403).json({ success: false, message: 'Access denied. Teacher role required.' });
        }

        const { classId, subjectId, termId, sessionId, status, page = 1, limit = 1000 } = req.query; // ✅ Increased limit from 100 to 1000

        // Use centralized term/session resolver
        const resolved = await resolveTermAndSession(termId, sessionId);

        // Get teacher's assignments to filter valid combinations
        const teacherAssignments = await TeacherAssignment.find({
            teacher_id: req.user.id,
            isActive: true
        }).populate('class_id', 'name').populate('subject_id', 'name'); // ✅ Added populate for logging

        if (teacherAssignments.length === 0) {
            return res.json({ success: true, data: [], message: 'No assignments found.' });
        }

        // ✅ Determine final term and session IDs upfront
        const finalTermId = (termId && mongoose.Types.ObjectId.isValid(termId)) 
            ? new mongoose.Types.ObjectId(termId) 
            : (resolved.termId ? new mongoose.Types.ObjectId(resolved.termId) : null);
        
        const finalSessionId = (sessionId && mongoose.Types.ObjectId.isValid(sessionId)) 
            ? new mongoose.Types.ObjectId(sessionId) 
            : (resolved.sessionId ? new mongoose.Types.ObjectId(resolved.sessionId) : null);

        console.log(`[CA SUBMISSIONS] Term: ${resolved.termName} (${finalTermId}), Session: ${resolved.sessionName} (${finalSessionId})`);
        console.log(`[CA SUBMISSIONS] Teacher has ${teacherAssignments.length} assignment(s)`);

        // ✅ FIX: Build OR conditions with termId/sessionId INSIDE each branch
        const orConditions = teacherAssignments
            .filter(a => a.class_id && a.subject_id) // ✅ Filter out null references
            .map(a => {
                const condition = {
                    classId: a.class_id,
                    subjectId: a.subject_id
                };
                // ✅ CRITICAL: Include termId and sessionId in EACH OR branch
                if (finalTermId) condition.termId = finalTermId;
                if (finalSessionId) condition.sessionId = finalSessionId;
                return condition;
            });

        if (orConditions.length === 0) {
            return res.json({ success: true, data: [], message: 'No valid assignments found.' });
        }

        // ✅ Build query - termId/sessionId are now INSIDE $or, not at top level
        const query = {
            teacherId: req.user.id,
            $or: orConditions
        };

        // Add optional filters (NOT term/session since they're already in $or)
        if (classId) query.classId = classId;
        if (subjectId) query.subjectId = subjectId;
        if (status) query.status = status;

        const skip = (page - 1) * limit;

        const [assessments, total] = await Promise.all([
            ContinuousAssessment.find(query)
                .populate('studentId', 'firstName lastName admissionNumber')
                .populate('classId', 'name level section')
                .populate('subjectId', 'name code')
                .populate('termId', 'name')
                .populate('sessionId', 'name')
                .populate('approvedBy', 'name')
                .sort({ updatedAt: -1 })
                .skip(skip)
                .limit(parseInt(limit)),
            ContinuousAssessment.countDocuments(query)
        ]);

        console.log(`[CA SUBMISSIONS] Found ${total} total, returning ${assessments.length}`);

        // Group by class and subject for summary
        const summary = {};
        assessments.forEach(a => {
            const key = `${a.classId?._id}-${a.subjectId?._id}`;
            if (!summary[key]) {
                summary[key] = {
                    className: a.classId?.name || 'Unknown',
                    classSection: a.classId?.section || '',
                    subjectName: a.subjectId?.name || 'Unknown',
                    total: 0,
                    draft: 0,
                    submitted: 0,
                    approved: 0
                };
            }
            summary[key].total++;
            summary[key][a.status]++;
        });

        res.json({
            success: true,
            data: assessments,
            summary: Object.values(summary),
            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total,
                pages: Math.ceil(total / limit)
            },
            debug: {
                resolvedTerm: resolved.termName,
                resolvedSession: resolved.sessionName,
                finalTermId: finalTermId?.toString(),
                finalSessionId: finalSessionId?.toString(),
                assignmentsCount: teacherAssignments.length,
                orConditionsCount: orConditions.length
            },
            message: `Found ${total} assessment(s) for term: ${resolved.termName}, session: ${resolved.sessionName}`
        });
    } catch (error) {
        console.error('[TEACHER CA SUBMISSIONS] Error:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// POST /api/teacher-ca/push-test-results (no testId in URL - what frontend calls)
app.post('/api/teacher-ca/push-test-results', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'teacher') {
            return res.status(403).json({ success: false, message: 'Access denied. Teacher role required.' });
        }

        const { 
            classId, subjectId, termId, sessionId, 
            assessments, pushType, overwriteTestScore 
        } = req.body;
        const teacherId = req.user.id;

        if (!classId || !subjectId || !termId || !sessionId || !assessments) {
            return res.status(400).json({
                success: false,
                message: 'classId, subjectId, termId, sessionId, and assessments are required'
            });
        }

        if (!assessments || !Array.isArray(assessments) || assessments.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'Assessments array is required and must not be empty'
            });
        }

        // Verify teacher assignment
        const assignment = await TeacherAssignment.findOne({
            teacher_id: teacherId,
            class_id: classId,
            subject_id: subjectId,
            isActive: true
        });

        if (!assignment) {
            return res.status(403).json({
                success: false,
                message: 'Access denied. You are not assigned to this class and subject combination.'
            });
        }

        // Get students for validation
        const classStudents = await Student.find({ classId }).select('_id');
        const classStudentIds = new Set(classStudents.map(s => s._id.toString()));

        const validateScore = (score, max) => {
            if (score === undefined || score === null) return 0;
            return Math.min(Math.max(Number(score) || 0, 0), max);
        };

        let created = 0, updated = 0, skipped = 0;
        const errors = [];

        for (const item of assessments) {
            try {
                if (!item.studentId) {
                    errors.push({ studentId: 'missing', message: 'Student ID is required' });
                    continue;
                }

                if (!classStudentIds.has(item.studentId.toString())) {
                    errors.push({ studentId: item.studentId, message: 'Student not in this class' });
                    skipped++;
                    continue;
                }

                // Skip approved records
                const existingApproved = await ContinuousAssessment.findOne({
                    studentId: item.studentId,
                    classId, subjectId, termId, sessionId,
                    status: 'approved'
                });

                if (existingApproved) {
                    skipped++;
                    continue;
                }

                const existingCA = await ContinuousAssessment.findOne({
                    studentId: item.studentId,
                    classId, subjectId, termId, sessionId
                });

                // ── TEST MODE ──
                if (pushType === 'test') {
                    const newTestScore = validateScore(item.testScore, 20);

                    if (existingCA) {
                        if (overwriteTestScore) {
                            existingCA.testScore = newTestScore;
                        } else if (item.testScoreOnly) {
                            if (!existingCA.testScore || existingCA.testScore === 0) {
                                existingCA.testScore = newTestScore;
                            }
                        } else {
                            existingCA.testScore = newTestScore;
                            if (item.noteTakingScore !== undefined) existingCA.noteTakingScore = validateScore(item.noteTakingScore, 10);
                            if (item.assignmentScore !== undefined) existingCA.assignmentScore = validateScore(item.assignmentScore, 10);
                            if (item.examScore !== undefined) existingCA.examScore = validateScore(item.examScore, 60);
                        }
                        existingCA.totalCA = (existingCA.testScore || 0) + (existingCA.noteTakingScore || 0) + (existingCA.assignmentScore || 0);
                        existingCA.totalScore = existingCA.totalCA + (existingCA.examScore || 0);
                        const { grade, remark } = await calculateGrade(existingCA.totalScore);
                        existingCA.grade = grade;
                        existingCA.remark = remark;
                        existingCA.status = 'draft';
                        await existingCA.save();
                        updated++;
                    } else {
                        const vNote = validateScore(item.noteTakingScore, 10);
                        const vAssign = validateScore(item.assignmentScore, 10);
                        const vExam = validateScore(item.examScore, 60);
                        const totalCA = newTestScore + vNote + vAssign;
                        const totalScore = totalCA + vExam;
                        const { grade, remark } = await calculateGrade(totalScore);

                        await ContinuousAssessment.create({
                            studentId: item.studentId,
                            classId, subjectId, termId, sessionId, teacherId,
                            testScore: newTestScore,
                            noteTakingScore: vNote,
                            assignmentScore: vAssign,
                            totalCA, examScore: vExam, totalScore,
                            grade, remark, status: 'draft'
                        });
                        created++;
                    }
                }

                // ── EXAM MODE ──
                else if (pushType === 'exam') {
                    const increment = validateScore(item.examScoreIncrement, 20);

                    if (existingCA) {
                        existingCA.examScore = Math.min((existingCA.examScore || 0) + increment, 60);
                        existingCA.totalCA = (existingCA.testScore || 0) + (existingCA.noteTakingScore || 0) + (existingCA.assignmentScore || 0);
                        existingCA.totalScore = existingCA.totalCA + existingCA.examScore;
                        const { grade, remark } = await calculateGrade(existingCA.totalScore);
                        existingCA.grade = grade;
                        existingCA.remark = remark;
                        existingCA.status = 'draft';
                        await existingCA.save();
                        updated++;
                    } else {
                        const totalScore = Math.min(increment, 60);
                        const { grade, remark } = await calculateGrade(totalScore);

                        await ContinuousAssessment.create({
                            studentId: item.studentId,
                            classId, subjectId, termId, sessionId, teacherId,
                            testScore: 0, noteTakingScore: 0, assignmentScore: 0,
                            totalCA: 0, examScore: Math.min(increment, 60),
                            totalScore, grade, remark, status: 'draft'
                        });
                        created++;
                    }
                }

                // ── FALLBACK ──
                else {
                    const newTestScore = validateScore(item.testScore, 20);

                    if (existingCA) {
                        if (!existingCA.testScore || existingCA.testScore === 0) {
                            existingCA.testScore = newTestScore;
                        }
                        existingCA.totalCA = (existingCA.testScore || 0) + (existingCA.noteTakingScore || 0) + (existingCA.assignmentScore || 0);
                        existingCA.totalScore = existingCA.totalCA + (existingCA.examScore || 0);
                        const { grade, remark } = await calculateGrade(existingCA.totalScore);
                        existingCA.grade = grade;
                        existingCA.remark = remark;
                        existingCA.status = 'draft';
                        await existingCA.save();
                        updated++;
                    } else {
                        const { grade, remark } = await calculateGrade(newTestScore);

                        await ContinuousAssessment.create({
                            studentId: item.studentId,
                            classId, subjectId, termId, sessionId, teacherId,
                            testScore: newTestScore,
                            noteTakingScore: 0, assignmentScore: 0,
                            totalCA: 0, examScore: 0,
                            totalScore: newTestScore, grade, remark, status: 'draft'
                        });
                        created++;
                    }
                }

            } catch (err) {
                errors.push({ studentId: item.studentId, message: err.message });
            }
        }

        const pushLabel = pushType === 'exam' ? 'Exam' : 'CA Test';

        console.log(`[PUSH ${pushLabel.toUpperCase()}] Teacher: ${teacherId}, Created: ${created}, Updated: ${updated}, Skipped: ${skipped}`);

        res.json({
            success: true,
            message: `Test results pushed as ${pushLabel} successfully`,
            data: {
                summary: { created, updated, skipped, errors: errors.length },
                errors: errors.length > 0 ? errors : undefined
            }
        });

    } catch (error) {
        console.error('[PUSH TEST RESULTS] Error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to push test results',
            error: error.message
        });
    }
});


// POST - Bulk upload CA for multiple students (assignment-protected)
app.post('/teacher/ca/upload/bulk', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'teacher') {
            return res.status(403).json({ success: false, message: 'Access denied. Teacher role required.' });
        }

        const { 
            classId, subjectId, termId, sessionId, 
            assessments 
        } = req.body;

        if (!classId || !subjectId || !termId || !sessionId) {
            return res.status(400).json({ 
                success: false, 
                message: 'Class, Subject, Term, and Session are required.' 
            });
        }

        if (!assessments || !Array.isArray(assessments) || assessments.length === 0) {
            return res.status(400).json({ 
                success: false, 
                message: 'Assessments array is required.' 
            });
        }

        // ========== CRITICAL: Verify teacher assignment ==========
        const assignment = await TeacherAssignment.findOne({
            teacher_id: req.user.id,
            class_id: classId,
            subject_id: subjectId,
            isActive: true
        });

        if (!assignment) {
            return res.status(403).json({ 
                success: false, 
                message: 'Access denied. You are not assigned to this class and subject combination.' 
            });
        }

        // Get all students in this class for validation
        const classStudents = await Student.find({ classId }).select('_id');
        const classStudentIds = new Set(classStudents.map(s => s._id.toString()));

        const validateScore = (score, max) => {
            if (score === undefined || score === null) return 0;
            return Math.min(Math.max(Number(score) || 0, 0), max);
        };

        const results = [];
        const errors = [];
        let createdCount = 0;
        let updatedCount = 0;
        let skippedCount = 0;

        for (const item of assessments) {
            try {
                const { studentId, testScore, noteTakingScore, assignmentScore, examScore } = item;

                if (!studentId) {
                    errors.push({ studentId: 'missing', message: 'Student ID is required' });
                    continue;
                }

                // Verify student belongs to this class
                if (!classStudentIds.has(studentId.toString())) {
                    errors.push({ 
                        studentId, 
                        message: 'Student is not enrolled in this class' 
                    });
                    skippedCount++;
                    continue;
                }

                // Check for existing approved CA
                const existingApproved = await ContinuousAssessment.findOne({
                    studentId,
                    subjectId,
                    termId,
                    sessionId,
                    status: 'approved'
                });

                if (existingApproved) {
                    errors.push({ 
                        studentId, 
                        message: 'CA already approved - cannot modify' 
                    });
                    skippedCount++;
                    continue;
                }

                const validatedTestScore = validateScore(testScore, 20);
                const validatedNoteScore = validateScore(noteTakingScore, 10);
                const validatedAssignmentScore = validateScore(assignmentScore, 10);
                const validatedExamScore = validateScore(examScore, 60);

                const totalCA = validatedTestScore + validatedNoteScore + validatedAssignmentScore;
                const totalScore = totalCA + validatedExamScore;
                const { grade, remark } = await calculateGrade(totalScore);

                const existingCA = await ContinuousAssessment.findOne({
                    studentId,
                    subjectId,
                    termId,
                    sessionId
                });

                if (existingCA) {
                    existingCA.testScore = validatedTestScore;
                    existingCA.noteTakingScore = validatedNoteScore;
                    existingCA.assignmentScore = validatedAssignmentScore;
                    existingCA.totalCA = totalCA;
                    existingCA.examScore = validatedExamScore;
                    existingCA.totalScore = totalScore;
                    existingCA.grade = grade;
                    existingCA.remark = remark;
                    existingCA.teacherId = req.user.id;
                    existingCA.classId = classId;
                    existingCA.status = 'draft';
                    await existingCA.save();
                    updatedCount++;
                    results.push({ studentId, action: 'updated', totalScore, grade });
                } else {
                    const newAssessment = new ContinuousAssessment({
                        studentId,
                        classId,
                        subjectId,
                        termId,
                        sessionId,
                        teacherId: req.user.id,
                        testScore: validatedTestScore,
                        noteTakingScore: validatedNoteScore,
                        assignmentScore: validatedAssignmentScore,
                        totalCA,
                        examScore: validatedExamScore,
                        totalScore,
                        grade,
                        remark,
                        status: 'draft'
                    });
                    await newAssessment.save();
                    createdCount++;
                    results.push({ studentId, action: 'created', totalScore, grade });
                }
            } catch (error) {
                errors.push({ studentId: item.studentId, message: error.message });
            }
        }

        res.json({
            success: true,
            message: `CA upload completed`,
            data: {
                summary: {
                    total: assessments.length,
                    created: createdCount,
                    updated: updatedCount,
                    skipped: skippedCount,
                    errors: errors.length
                },
                results,
                errors: errors.length > 0 ? errors : undefined
            }
        });
    } catch (error) {
        console.error('[TEACHER CA BULK UPLOAD] Error:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// GET - Teacher's own CA submissions and their status
// GET - Teacher's own CA submissions and their status - FIXED
app.get('/teacher/ca/submissions', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'teacher') {
            return res.status(403).json({ success: false, message: 'Access denied. Teacher role required.' });
        }

        const { classId, subjectId, termId, sessionId, status, page = 1, limit = 100 } = req.query;

        // Use centralized term/session resolver
        const resolved = await resolveTermAndSession(termId, sessionId);

        // Get teacher's assignments to filter valid combinations
        const teacherAssignments = await TeacherAssignment.find({
            teacher_id: req.user.id,
            isActive: true
        });

        if (teacherAssignments.length === 0) {
            return res.json({ success: true, data: [], message: 'No assignments found.' });
        }

        // Build query for class-subject combinations teacher is assigned to
        const classSubjectCombinations = teacherAssignments.map(a => ({
            classId: a.class_id,
            subjectId: a.subject_id
        }));

        const orConditions = classSubjectCombinations.map(c => ({
            classId: c.classId,
            subjectId: c.subjectId
        }));

        const query = {
            teacherId: req.user.id,
            $or: orConditions
        };

        // Use resolved term/session (or allow override with query params)
        if (termId && mongoose.Types.ObjectId.isValid(termId)) {
            query.termId = new mongoose.Types.ObjectId(termId);
        } else if (resolved.termId) {
            query.termId = resolved.termId;
        }

        if (sessionId && mongoose.Types.ObjectId.isValid(sessionId)) {
            query.sessionId = new mongoose.Types.ObjectId(sessionId);
        } else if (resolved.sessionId) {
            query.sessionId = resolved.sessionId;
        }

        if (classId) query.classId = classId;
        if (subjectId) query.subjectId = subjectId;
        if (status) query.status = status;

        const skip = (page - 1) * limit;

        const [assessments, total] = await Promise.all([
            ContinuousAssessment.find(query)
                .populate('studentId', 'firstName lastName admissionNumber')
                .populate('classId', 'name level section')
                .populate('subjectId', 'name code')
                .populate('termId', 'name')
                .populate('sessionId', 'name')
                .populate('approvedBy', 'name')
                // FIX: Sort by updatedAt to show recently approved items first
                .sort({ updatedAt: -1 })
                .skip(skip)
                .limit(parseInt(limit)),
            ContinuousAssessment.countDocuments(query)
        ]);

        // Group by class and subject for summary
        const summary = {};
        assessments.forEach(a => {
            const key = `${a.classId._id}-${a.subjectId._id}`;
            if (!summary[key]) {
                summary[key] = {
                    className: a.classId.name,
                    classSection: a.classId.section,
                    subjectName: a.subjectId.name,
                    total: 0,
                    draft: 0,
                    submitted: 0,
                    approved: 0
                };
            }
            summary[key].total++;
            summary[key][a.status]++;
        });

        res.json({
            success: true,
            data: assessments,
            summary: Object.values(summary),
            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total,
                pages: Math.ceil(total / limit)
            },
            debug: {
                resolvedTerm: resolved.termName,
                resolvedSession: resolved.sessionName,
                queryTermId: query.termId,
                querySessionId: query.sessionId
            },
            message: `Found ${total} assessment(s) for term: ${resolved.termName}, session: ${resolved.sessionName}`
        });
    } catch (error) {
        console.error('[TEACHER CA SUBMISSIONS] Error:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// ===================================================================
// *** GET ALL APPROVED CAs FOR UNAPPROVE VIEW ***
// ===================================================================
// POST - Bulk approve by filters (for Admin CA View)
// ============================================
// CONTINUOUS ASSESSMENTS ROUTES
// ============================================

// ⚠️ IMPORTANT: Specific routes MUST come BEFORE parameterized routes!

// --- BULK ROUTES (Specific paths first) ---

// ✅ This MUST come before any /bulk/:id or /bulk/:action routes
// ============================================
// CONTINUOUS ASSESSMENTS ROUTES
// ============================================
// ⚠️ CRITICAL: Specific string routes MUST come BEFORE parameterized routes (:id, :action)

// ---------------------------------------------------------------
// 1. BULK ROUTES (Specific paths - MUST BE FIRST)
// ---------------------------------------------------------------

// POST /continuous-assessments/bulk/approve-by-filters
app.post('/continuous-assessments/bulk/approve-by-filters', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ 
                success: false, 
                message: 'Access denied. Admin role required.' 
            });
        }

        const { termId, sessionId, classId, subjectId, excludedIds } = req.body;

        // Build filter query
        const filter = { 
            status: 'submitted',
            isActive: true
        };

        if (termId && mongoose.Types.ObjectId.isValid(termId)) {
            filter.termId = new mongoose.Types.ObjectId(termId);
        }
        if (sessionId && mongoose.Types.ObjectId.isValid(sessionId)) {
            filter.sessionId = new mongoose.Types.ObjectId(sessionId);
        }
        if (classId && mongoose.Types.ObjectId.isValid(classId)) {
            filter.classId = new mongoose.Types.ObjectId(classId);
        }
        if (subjectId && mongoose.Types.ObjectId.isValid(subjectId)) {
            filter.subjectId = new mongoose.Types.ObjectId(subjectId);
        }

        // Exclude specific IDs if provided
        if (excludedIds && excludedIds.length > 0) {
            const validExcludedIds = excludedIds
                .filter(id => mongoose.Types.ObjectId.isValid(id))
                .map(id => new mongoose.Types.ObjectId(id));
            
            if (validExcludedIds.length > 0) {
                filter._id = { $nin: validExcludedIds };
            }
        }

        console.log('[BULK APPROVE BY FILTERS] Filter:', JSON.stringify(filter, null, 2));

        const result = await ContinuousAssessment.updateMany(
            filter,
            { 
                $set: { 
                    status: 'approved', 
                    approvedBy: req.user._id || req.user.id,
                    approvedAt: new Date(),
                    updatedAt: new Date()
                } 
            }
        );

        const nowApproved = await ContinuousAssessment.countDocuments({
            ...filter,
            status: 'approved'
        });

        console.log(`[BULK APPROVE BY FILTERS] Modified: ${result.modifiedCount}`);

        res.json({
            success: true,
            message: `Successfully approved ${result.modifiedCount} assessment(s).`,
            data: {
                requested: 'filtered',
                found: result.matchedCount,
                modified: result.modifiedCount,
                nowInApprovedStatus: nowApproved
            }
        });

    } catch (error) {
        console.error('[BULK APPROVE BY FILTERS] Error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Internal server error', 
            error: error.message 
        });
    }
});

// POST /continuous-assessments/bulk/unapprove
app.post('/continuous-assessments/bulk/unapprove', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ 
                success: false, 
                message: 'Access denied. Admin role required.' 
            });
        }

        const { ids, termId, sessionId, classId, subjectId } = req.body;
        let filter = { status: 'approved', isActive: true };

        // Support both ID array and filter-based unapproval
        if (ids && ids.length > 0) {
            const validIds = ids
                .filter(id => mongoose.Types.ObjectId.isValid(id))
                .map(id => new mongoose.Types.ObjectId(id));
            
            if (validIds.length === 0) {
                return res.status(400).json({ 
                    success: false, 
                    message: 'No valid IDs provided.' 
                });
            }
            filter._id = { $in: validIds };
        } else {
            // Filter-based unapproval
            if (termId && mongoose.Types.ObjectId.isValid(termId)) {
                filter.termId = new mongoose.Types.ObjectId(termId);
            }
            if (sessionId && mongoose.Types.ObjectId.isValid(sessionId)) {
                filter.sessionId = new mongoose.Types.ObjectId(sessionId);
            }
            if (classId && mongoose.Types.ObjectId.isValid(classId)) {
                filter.classId = new mongoose.Types.ObjectId(classId);
            }
            if (subjectId && mongoose.Types.ObjectId.isValid(subjectId)) {
                filter.subjectId = new mongoose.Types.ObjectId(subjectId);
            }
        }

        const result = await ContinuousAssessment.updateMany(
            filter,
            { 
                $set: { 
                    status: 'submitted', 
                    $unset: { approvedBy: 1, approvedAt: 1 },
                    updatedAt: new Date()
                } 
            }
        );

        const nowSubmitted = await ContinuousAssessment.countDocuments({
            ...filter,
            status: 'submitted'
        });

        res.json({
            success: true,
            message: `Successfully unapproved ${result.modifiedCount} assessment(s). They are now in "submitted" status.`,
            data: {
                requested: ids ? ids.length : 'filtered',
                found: result.matchedCount,
                modified: result.modifiedCount,
                nowInSubmittedStatus: nowSubmitted
            }
        });

    } catch (error) {
        console.error('[BULK UNAPPROVE] Error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Internal server error', 
            error: error.message 
        });
    }
});

// POST /continuous-assessments/bulk/reapprove
app.post('/continuous-assessments/bulk/reapprove', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ 
                success: false, 
                message: 'Access denied. Admin role required.' 
            });
        }

        const { ids } = req.body;

        if (!ids || !Array.isArray(ids) || ids.length === 0) {
            return res.status(400).json({ 
                success: false, 
                message: 'An array of assessment IDs is required.' 
            });
        }

        const validIds = ids
            .filter(id => mongoose.Types.ObjectId.isValid(id))
            .map(id => new mongoose.Types.ObjectId(id));

        if (validIds.length === 0) {
            return res.status(400).json({ 
                success: false, 
                message: 'No valid IDs provided.' 
            });
        }

        const result = await ContinuousAssessment.updateMany(
            { 
                _id: { $in: validIds }, 
                isActive: true 
            },
            { 
                $set: { 
                    status: 'approved', 
                    approvedBy: req.user._id || req.user.id,
                    approvedAt: new Date(),
                    updatedAt: new Date()
                } 
            }
        );

        res.json({
            success: true,
            message: `Successfully re-approved ${result.modifiedCount} assessment(s).`,
            data: {
                requested: ids.length,
                validIds: validIds.length,
                found: result.matchedCount,
                modified: result.modifiedCount
            }
        });

    } catch (error) {
        console.error('[BULK REAPPROVE] Error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Internal server error', 
            error: error.message 
        });
    }
});

// POST /continuous-assessments/bulk
app.post('/continuous-assessments/bulk', authenticateToken, async (req, res) => {
    try {
        const { assessments } = req.body;

        if (!assessments || !Array.isArray(assessments) || assessments.length === 0) {
            return res.status(400).json({ 
                success: false, 
                message: 'An array of assessment objects is required.' 
            });
        }

        // Prepare documents with defaults
        const docs = assessments.map(a => ({
            studentId: a.studentId,
            classId: a.classId,
            subjectId: a.subjectId,
            termId: a.termId,
            sessionId: a.sessionId,
            teacherId: a.teacherId || req.user._id || req.user.id,
            testScore: a.testScore || 0,
            assignmentScore: a.assignmentScore || 0,
            noteTakingScore: a.noteTakingScore || 0,
            examScore: a.examScore || 0,
            status: a.status || 'draft',
            isActive: true,
            createdAt: new Date(),
            updatedAt: new Date()
        }));

        const result = await ContinuousAssessment.insertMany(docs, { ordered: false });

        res.status(201).json({
            success: true,
            message: `Successfully created ${result.length} assessment(s).`,
            data: {
                requested: assessments.length,
                created: result.length
            }
        });

    } catch (error) {
        console.error('[BULK CREATE] Error:', error);
        
        // Handle duplicate key errors gracefully
        if (error.code === 11000) {
            const duplicates = error.result?.insertedDocs?.length || 0;
            return res.status(200).json({
                success: true,
                message: `Created ${duplicates} assessment(s). Some duplicates were skipped.`,
                data: {
                    requested: req.body.assessments?.length || 0,
                    created: duplicates,
                    duplicatesSkipped: true
                }
            });
        }

        res.status(500).json({ 
            success: false, 
            message: 'Internal server error', 
            error: error.message 
        });
    }
});


// ---------------------------------------------------------------
// 2. INDIVIDUAL ROUTES (Parameterized - MUST COME AFTER SPECIFIC ROUTES)
// ---------------------------------------------------------------

// POST /continuous-assessments (Create single)
app.post('/continuous-assessments', authenticateToken, async (req, res) => {
    try {
        const {
            studentId, classId, subjectId, termId, sessionId, teacherId,
            testScore, assignmentScore, noteTakingScore, examScore, status
        } = req.body;

        // Validate required fields
        if (!studentId || !classId || !subjectId || !termId || !sessionId) {
            return res.status(400).json({ 
                success: false, 
                message: 'studentId, classId, subjectId, termId, and sessionId are required.' 
            });
        }

        const assessment = new ContinuousAssessment({
            studentId,
            classId,
            subjectId,
            termId,
            sessionId,
            teacherId: teacherId || req.user._id || req.user.id,
            testScore: testScore || 0,
            assignmentScore: assignmentScore || 0,
            noteTakingScore: noteTakingScore || 0,
            examScore: examScore || 0,
            status: status || 'draft',
            isActive: true
        });

        await assessment.save();

        res.status(201).json({
            success: true,
            message: 'Assessment created successfully.',
            data: assessment
        });

    } catch (error) {
        console.error('[CREATE ASSESSMENT] Error:', error);
        
        if (error.code === 11000) {
            return res.status(409).json({ 
                success: false, 
                message: 'An assessment already exists for this student, subject, term, and session.' 
            });
        }

        res.status(500).json({ 
            success: false, 
            message: 'Internal server error', 
            error: error.message 
        });
    }
});

// GET /continuous-assessments (Get all with filters)
app.get('/continuous-assessments', authenticateToken, async (req, res) => {
    try {
        const { 
            termId, sessionId, classId, subjectId, teacherId, studentId,
            status, search, page = 1, limit = 50 
        } = req.query;

        const filter = { isActive: true };

        if (termId && mongoose.Types.ObjectId.isValid(termId)) {
            filter.termId = new mongoose.Types.ObjectId(termId);
        }
        if (sessionId && mongoose.Types.ObjectId.isValid(sessionId)) {
            filter.sessionId = new mongoose.Types.ObjectId(sessionId);
        }
        if (classId && mongoose.Types.ObjectId.isValid(classId)) {
            filter.classId = new mongoose.Types.ObjectId(classId);
        }
        if (subjectId && mongoose.Types.ObjectId.isValid(subjectId)) {
            filter.subjectId = new mongoose.Types.ObjectId(subjectId);
        }
        if (teacherId && mongoose.Types.ObjectId.isValid(teacherId)) {
            filter.teacherId = new mongoose.Types.ObjectId(teacherId);
        }
        if (studentId && mongoose.Types.ObjectId.isValid(studentId)) {
            filter.studentId = new mongoose.Types.ObjectId(studentId);
        }
        if (status && status !== 'all') {
            filter.status = status;
        }

        // Search by student name (requires population)
        let assessments;
        let total;

        if (search) {
            // If searching, we need to populate first to search by name
            const skip = (parseInt(page) - 1) * parseInt(limit);
            
            assessments = await ContinuousAssessment.find(filter)
                .populate('studentId', 'firstName lastName admissionNumber')
                .populate('classId', 'name level section')
                .populate('subjectId', 'name code')
                .populate('teacherId', 'firstName lastName')
                .populate('termId', 'name')
                .populate('sessionId', 'name')
                .skip(skip)
                .limit(parseInt(limit))
                .sort({ updatedAt: -1 });

            // Filter by search term in memory
            const searchTerm = search.toLowerCase();
            assessments = assessments.filter(a => {
                const studentName = a.studentId 
                    ? `${a.studentId.firstName || ''} ${a.studentId.lastName || ''}`.toLowerCase() 
                    : '';
                const admissionNumber = a.studentId?.admissionNumber?.toLowerCase() || '';
                return studentName.includes(searchTerm) || admissionNumber.includes(searchTerm);
            });

            total = await ContinuousAssessment.countDocuments(filter);
        } else {
            total = await ContinuousAssessment.countDocuments(filter);
            const skip = (parseInt(page) - 1) * parseInt(limit);
            
            assessments = await ContinuousAssessment.find(filter)
                .populate('studentId', 'firstName lastName admissionNumber')
                .populate('classId', 'name level section')
                .populate('subjectId', 'name code')
                .populate('teacherId', 'firstName lastName')
                .populate('termId', 'name')
                .populate('sessionId', 'name')
                .skip(skip)
                .limit(parseInt(limit))
                .sort({ updatedAt: -1 });
        }

        // Calculate summary
        const statusCounts = await ContinuousAssessment.aggregate([
            { $match: filter },
            { $group: { _id: '$status', count: { $sum: 1 } } }
        ]);

        res.json({
            success: true,
            data: assessments,
            summary: {
                total,
                byStatus: statusCounts
            },
            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total,
                pages: Math.ceil(total / parseInt(limit))
            }
        });

    } catch (error) {
        console.error('[GET ASSESSMENTS] Error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Internal server error', 
            error: error.message 
        });
    }
});

// GET /continuous-assessments/:id (Get single)
app.get('/continuous-assessments/:id', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ 
                success: false, 
                message: 'Invalid assessment ID.' 
            });
        }

        const assessment = await ContinuousAssessment.findOne({ 
            _id: id, 
            isActive: true 
        })
        .populate('studentId', 'firstName lastName admissionNumber gender')
        .populate('classId', 'name level section')
        .populate('subjectId', 'name code')
        .populate('teacherId', 'firstName lastName')
        .populate('termId', 'name')
        .populate('sessionId', 'name')
        .populate('approvedBy', 'firstName lastName');

        if (!assessment) {
            return res.status(404).json({ 
                success: false, 
                message: 'Assessment not found.' 
            });
        }

        res.json({
            success: true,
            data: assessment
        });

    } catch (error) {
        console.error('[GET ASSESSMENT BY ID] Error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Internal server error', 
            error: error.message 
        });
    }
});

// PUT /continuous-assessments/:id/submit
app.put('/continuous-assessments/:id/submit', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ 
                success: false, 
                message: 'Invalid assessment ID.' 
            });
        }

        const assessment = await ContinuousAssessment.findOneAndUpdate(
            { _id: id, isActive: true },
            { 
                $set: { 
                    status: 'submitted', 
                    updatedAt: new Date() 
                } 
            },
            { new: true }
        );

        if (!assessment) {
            return res.status(404).json({ 
                success: false, 
                message: 'Assessment not found.' 
            });
        }

        res.json({
            success: true,
            message: 'Assessment submitted for approval.',
            data: assessment
        });

    } catch (error) {
        console.error('[SUBMIT ASSESSMENT] Error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Internal server error', 
            error: error.message 
        });
    }
});

// PUT /continuous-assessments/:id/approve
app.put('/continuous-assessments/:id/approve', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ 
                success: false, 
                message: 'Access denied. Admin role required.' 
            });
        }

        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ 
                success: false, 
                message: 'Invalid assessment ID.' 
            });
        }

        const assessment = await ContinuousAssessment.findOneAndUpdate(
            { _id: id, isActive: true },
            { 
                $set: { 
                    status: 'approved', 
                    approvedBy: req.user._id || req.user.id,
                    approvedAt: new Date(),
                    updatedAt: new Date() 
                } 
            },
            { new: true }
        );

        if (!assessment) {
            return res.status(404).json({ 
                success: false, 
                message: 'Assessment not found.' 
            });
        }

        res.json({
            success: true,
            message: 'Assessment approved.',
            data: assessment
        });

    } catch (error) {
        console.error('[APPROVE ASSESSMENT] Error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Internal server error', 
            error: error.message 
        });
    }
});

// PUT /continuous-assessments/:id/unapprove
app.put('/continuous-assessments/:id/unapprove', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ 
                success: false, 
                message: 'Access denied. Admin role required.' 
            });
        }

        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ 
                success: false, 
                message: 'Invalid assessment ID.' 
            });
        }

        const assessment = await ContinuousAssessment.findOneAndUpdate(
            { _id: id, isActive: true },
            { 
                $set: { 
                    status: 'submitted', 
                    updatedAt: new Date() 
                },
                $unset: { 
                    approvedBy: 1, 
                    approvedAt: 1 
                } 
            },
            { new: true }
        );

        if (!assessment) {
            return res.status(404).json({ 
                success: false, 
                message: 'Assessment not found.' 
            });
        }

        res.json({
            success: true,
            message: 'Assessment unapproved. It is now in "submitted" status.',
            data: assessment
        });

    } catch (error) {
        console.error('[UNAPPROVE ASSESSMENT] Error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Internal server error', 
            error: error.message 
        });
    }
});

// DELETE /continuous-assessments/:id
app.delete('/continuous-assessments/:id', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ 
                success: false, 
                message: 'Invalid assessment ID.' 
            });
        }

        const assessment = await ContinuousAssessment.findOne({ _id: id, isActive: true });

        if (!assessment) {
            return res.status(404).json({ 
                success: false, 
                message: 'Assessment not found.' 
            });
        }

        // Soft delete approved records, hard delete others
        if (assessment.status === 'approved' && req.user.role === 'admin') {
            assessment.isActive = false;
            assessment.updatedAt = new Date();
            await assessment.save();

            res.json({
                success: true,
                message: 'Approved assessment soft-deleted.',
                data: { id, softDeleted: true }
            });
        } else {
            await ContinuousAssessment.deleteOne({ _id: id });

            res.json({
                success: true,
                message: 'Assessment deleted permanently.',
                data: { id, softDeleted: false }
            });
        }

    } catch (error) {
        console.error('[DELETE ASSESSMENT] Error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Internal server error', 
            error: error.message 
        });
    }
});
// ============================================
// ADMIN CA ROUTES - Add these BEFORE the parameterized routes
// ============================================

// GET /admin/ca/filter-options
app.get('/admin/ca/filter-options', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ 
                success: false, 
                message: 'Access denied. Admin role required.' 
            });
        }

        const { status } = req.query;

        // Get active term
        const activeTerm = await Term.findOne({ status: 'active' });
        
        // Get all terms and sessions
        const terms = await Term.find().sort({ name: 1 }).lean();
        const sessions = await Session.find().sort({ name: -1 }).lean();

        // Build filter for classes based on status
        const classFilter = { isActive: true };
        
        // If status is 'approved', get classes that have approved CAs
        // If status is 'submitted', get classes that have submitted CAs
        // Otherwise get all classes
        let classes = [];
        
        if (status === 'approved' || status === 'submitted') {
            // Get class IDs that have CAs with the specified status
            const classIdsWithStatus = await ContinuousAssessment.distinct('classId', {
                status: status,
                isActive: true
            });
            
            if (classIdsWithStatus.length > 0) {
                classes = await Class.find({ 
                    _id: { $in: classIdsWithStatus },
                    isActive: true 
                }).sort({ name: 1 }).lean();
            }
        } else {
            classes = await Class.find(classFilter).sort({ name: 1 }).lean();
        }

        // Format response
        const formattedTerms = terms.map(t => ({
            _id: t._id,
            name: t.name,
            status: t.status,
            session: t.sessionId
        }));

        const formattedSessions = sessions.map(s => ({
            _id: s._id,
            name: s.name
        }));

        const formattedClasses = classes.map(c => ({
            _id: c._id,
            name: c.name,
            level: c.level,
            section: c.section
        }));

        res.json({
            success: true,
            data: {
                terms: formattedTerms,
                sessions: formattedSessions,
                classes: formattedClasses,
                activeTerm: activeTerm ? {
                    _id: activeTerm._id,
                    name: activeTerm.name,
                    status: activeTerm.status,
                    session: activeTerm.sessionId
                } : null
            }
        });

    } catch (error) {
        console.error('[GET FILTER OPTIONS] Error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Internal server error', 
            error: error.message 
        });
    }
});

// GET /admin/ca/all
app.get('/admin/ca/all', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ 
                success: false, 
                message: 'Access denied. Admin role required.' 
            });
        }

        const { termId, sessionId, classId, subjectId, status, search } = req.query;

        const filter = { isActive: true };

        if (termId && mongoose.Types.ObjectId.isValid(termId)) {
            filter.termId = new mongoose.Types.ObjectId(termId);
        }
        if (sessionId && mongoose.Types.ObjectId.isValid(sessionId)) {
            filter.sessionId = new mongoose.Types.ObjectId(sessionId);
        }
        if (classId && mongoose.Types.ObjectId.isValid(classId)) {
            filter.classId = new mongoose.Types.ObjectId(classId);
        }
        if (subjectId && mongoose.Types.ObjectId.isValid(subjectId)) {
            filter.subjectId = new mongoose.Types.ObjectId(subjectId);
        }
        // Only apply status filter if explicitly provided and not 'all'
        if (status && status !== 'all') {
            filter.status = status;
        }

        let assessments;

        assessments = await ContinuousAssessment.find(filter)
            .populate('studentId', 'firstName lastName admissionNumber')
            .populate('classId', 'name level section')
            .populate('subjectId', 'name code')
            .populate('teacherId', 'firstName lastName')
            .populate('termId', 'name')
            .populate('sessionId', 'name')
            .sort({ updatedAt: -1 });

        // Search filter in memory if provided
        if (search) {
            const searchTerm = search.toLowerCase();
            assessments = assessments.filter(a => {
                const studentName = a.studentId 
                    ? `${a.studentId.firstName || ''} ${a.studentId.lastName || ''}`.toLowerCase() 
                    : '';
                const admissionNumber = a.studentId?.admissionNumber?.toLowerCase() || '';
                return studentName.includes(searchTerm) || admissionNumber.includes(searchTerm);
            });
        }

        // Calculate summary
        const total = assessments.length;
        const statusCounts = {};
        assessments.forEach(a => {
            statusCounts[a.status] = (statusCounts[a.status] || 0) + 1;
        });

        res.json({
            success: true,
            data: assessments,
            summary: {
                total,
                byStatus: Object.entries(statusCounts).map(([s, count]) => ({ status: s, count }))
            }
        });

    } catch (error) {
        console.error('[GET ADMIN CA ALL] Error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Internal server error', 
            error: error.message 
        });
    }
});

// GET /admin/ca/all-approved
app.get('/admin/ca/all-approved', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ 
                success: false, 
                message: 'Access denied. Admin role required.' 
            });
        }

        const { classId, subjectId, termId, sessionId } = req.query;

        const filter = { 
            status: 'approved',
            isActive: true 
        };

        if (classId && mongoose.Types.ObjectId.isValid(classId)) {
            filter.classId = new mongoose.Types.ObjectId(classId);
        }
        if (subjectId && mongoose.Types.ObjectId.isValid(subjectId)) {
            filter.subjectId = new mongoose.Types.ObjectId(subjectId);
        }
        if (termId && mongoose.Types.ObjectId.isValid(termId)) {
            filter.termId = new mongoose.Types.ObjectId(termId);
        }
        if (sessionId && mongoose.Types.ObjectId.isValid(sessionId)) {
            filter.sessionId = new mongoose.Types.ObjectId(sessionId);
        }

        const assessments = await ContinuousAssessment.find(filter)
            .populate('studentId', 'firstName lastName admissionNumber')
            .populate('classId', 'name level section')
            .populate('subjectId', 'name code')
            .populate('teacherId', 'firstName lastName')
            .populate('termId', 'name')
            .populate('sessionId', 'name')
            .sort({ updatedAt: -1 });

        // Build summary by term
        const byTermMap = new Map();
        assessments.forEach(a => {
            const termKey = `${a.termId?._id || 'unknown'}-${a.sessionId?._id || 'unknown'}`;
            if (!byTermMap.has(termKey)) {
                byTermMap.set(termKey, {
                    termId: a.termId?._id,
                    termName: a.termId?.name || 'Unknown',
                    sessionId: a.sessionId?._id,
                    sessionName: a.sessionId?.name || 'Unknown',
                    count: 0
                });
            }
            byTermMap.get(termKey).count++;
        });

        res.json({
            success: true,
            data: assessments,
            summary: {
                total: assessments.length,
                byTerm: Array.from(byTermMap.values())
            }
        });

    } catch (error) {
        console.error('[GET ALL APPROVED] Error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Internal server error', 
            error: error.message 
        });
    }
});

// GET /admin/ca/classes-with-approved
app.get('/admin/ca/classes-with-approved', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ 
                success: false, 
                message: 'Access denied. Admin role required.' 
            });
        }

        const { termId, sessionId } = req.query;

        const filter = { 
            status: 'approved',
            isActive: true 
        };

        if (termId && mongoose.Types.ObjectId.isValid(termId)) {
            filter.termId = new mongoose.Types.ObjectId(termId);
        }
        if (sessionId && mongoose.Types.ObjectId.isValid(sessionId)) {
            filter.sessionId = new mongoose.Types.ObjectId(sessionId);
        }

        // Aggregate by class
        const aggregation = await ContinuousAssessment.aggregate([
            { $match: filter },
            { $group: {
                _id: '$classId',
                approvedRecords: { $sum: 1 },
                uniqueSubjects: { $addToSet: '$subjectId' }
            }},
            { $project: {
                classId: '$_id',
                approvedRecords: 1,
                uniqueSubjects: { $size: '$uniqueSubjects' }
            }}
        ]);

        // Populate class details
        const classIds = aggregation.map(a => a.classId);
        const classes = await Class.find({ _id: { $in: classIds } }).lean();

        const result = aggregation.map(a => {
            const classInfo = classes.find(c => c._id.toString() === a.classId.toString());
            return {
                classId: a.classId,
                className: classInfo ? classInfo.name : 'Unknown',
                approvedRecords: a.approvedRecords,
                uniqueSubjects: a.uniqueSubjects
            };
        }).sort((a, b) => a.className.localeCompare(b.className));

        res.json({
            success: true,
            data: result
        });

    } catch (error) {
        console.error('[GET CLASSES WITH APPROVED] Error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Internal server error', 
            error: error.message 
        });
    }
});

// GET /admin/ca/classes/:classId/subjects-with-approved
app.get('/admin/ca/classes/:classId/subjects-with-approved', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ 
                success: false, 
                message: 'Access denied. Admin role required.' 
            });
        }

        const { classId } = req.params;
        const { termId, sessionId } = req.query;

        if (!mongoose.Types.ObjectId.isValid(classId)) {
            return res.status(400).json({ 
                success: false, 
                message: 'Invalid class ID.' 
            });
        }

        const filter = { 
            classId: new mongoose.Types.ObjectId(classId),
            status: 'approved',
            isActive: true 
        };

        if (termId && mongoose.Types.ObjectId.isValid(termId)) {
            filter.termId = new mongoose.Types.ObjectId(termId);
        }
        if (sessionId && mongoose.Types.ObjectId.isValid(sessionId)) {
            filter.sessionId = new mongoose.Types.ObjectId(sessionId);
        }

        // Aggregate by subject
        const aggregation = await ContinuousAssessment.aggregate([
            { $match: filter },
            { $group: {
                _id: '$subjectId',
                approvedRecords: { $sum: 1 }
            }}
        ]);

        // Populate subject details
        const subjectIds = aggregation.map(a => a._id);
        const subjects = await Subject.find({ _id: { $in: subjectIds } }).lean();

        const result = aggregation.map(a => {
            const subjectInfo = subjects.find(s => s._id.toString() === a._id.toString());
            return {
                subjectId: a._id,
                subjectName: subjectInfo ? subjectInfo.name : 'Unknown',
                approvedRecords: a.approvedRecords
            };
        }).sort((a, b) => a.subjectName.localeCompare(b.subjectName));

        res.json({
            success: true,
            data: result
        });

    } catch (error) {
        console.error('[GET SUBJECTS WITH APPROVED] Error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Internal server error', 
            error: error.message 
        });
    }
});

// GET /admin/ca/clear-approval-status/preview
app.get('/admin/ca/clear-approval-status/preview', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ 
                success: false, 
                message: 'Access denied. Admin role required.' 
            });
        }

        const { classId, subjectId, termId, sessionId } = req.query;

        if (!classId || !mongoose.Types.ObjectId.isValid(classId)) {
            return res.status(400).json({ 
                success: false, 
                message: 'Valid class ID is required.' 
            });
        }

        const filter = { 
            classId: new mongoose.Types.ObjectId(classId),
            status: 'approved',
            isActive: true 
        };

        if (subjectId && mongoose.Types.ObjectId.isValid(subjectId)) {
            filter.subjectId = new mongoose.Types.ObjectId(subjectId);
        }
        if (termId && mongoose.Types.ObjectId.isValid(termId)) {
            filter.termId = new mongoose.Types.ObjectId(termId);
        }
        if (sessionId && mongoose.Types.ObjectId.isValid(sessionId)) {
            filter.sessionId = new mongoose.Types.ObjectId(sessionId);
        }

        const assessments = await ContinuousAssessment.find(filter)
            .populate('studentId', 'firstName lastName admissionNumber')
            .populate('classId', 'name level section')
            .populate('subjectId', 'name code')
            .lean();

        // Get class and subject info from first record
        const firstRecord = assessments[0];
        const classInfo = firstRecord?.classId ? {
            _id: firstRecord.classId._id,
            name: firstRecord.classId.name,
            level: firstRecord.classId.level,
            section: firstRecord.classId.section
        } : null;

        const subjectInfo = firstRecord?.subjectId ? {
            _id: firstRecord.subjectId._id,
            name: firstRecord.subjectId.name,
            code: firstRecord.subjectId.code
        } : null;

        const students = assessments.map(a => ({
            studentId: a.studentId?._id,
            name: a.studentId ? `${a.studentId.firstName || ''} ${a.studentId.lastName || ''}`.trim() : 'Unknown',
            admissionNumber: a.studentId?.admissionNumber || '',
            totalScore: a.totalCA + a.examScore,
            grade: a.grade,
            assessmentId: a._id
        }));

        res.json({
            success: true,
            data: {
                classInfo,
                subjectInfo,
                totalRecords: students.length,
                students
            }
        });

    } catch (error) {
        console.error('[PREVIEW CLEAR APPROVAL] Error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Internal server error', 
            error: error.message 
        });
    }
});

// PATCH /admin/ca/clear-approval-status
app.patch('/admin/ca/clear-approval-status', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ 
                success: false, 
                message: 'Access denied. Admin role required.' 
            });
        }

        const { classId, subjectId, termId, sessionId, resetTo = 'draft' } = req.body;

        if (!classId || !mongoose.Types.ObjectId.isValid(classId)) {
            return res.status(400).json({ 
                success: false, 
                message: 'Valid class ID is required.' 
            });
        }

        const filter = { 
            classId: new mongoose.Types.ObjectId(classId),
            status: 'approved',
            isActive: true 
        };

        if (subjectId && mongoose.Types.ObjectId.isValid(subjectId)) {
            filter.subjectId = new mongoose.Types.ObjectId(subjectId);
        }
        if (termId && mongoose.Types.ObjectId.isValid(termId)) {
            filter.termId = new mongoose.Types.ObjectId(termId);
        }
        if (sessionId && mongoose.Types.ObjectId.isValid(sessionId)) {
            filter.sessionId = new mongoose.Types.ObjectId(sessionId);
        }

        const updateData = { 
            $set: { 
                status: resetTo,
                updatedAt: new Date()
            },
            $unset: { 
                approvedBy: 1, 
                approvedAt: 1 
            }
        };

        const result = await ContinuousAssessment.updateMany(filter, updateData);

        // Get subject info for response
        let subjectInfo = null;
        if (subjectId) {
            const subject = await Subject.findById(subjectId).lean();
            if (subject) {
                subjectInfo = { _id: subject._id, name: subject.name };
            }
        }

        res.json({
            success: true,
            message: `Successfully cleared approval status for ${result.modifiedCount} record(s).`,
            data: {
                result: {
                    recordsAffected: result.modifiedCount,
                    modified: result.modifiedCount,
                    nowInSubmittedStatus: result.modifiedCount
                },
                subjectInfo,
                resetTo
            }
        });

    } catch (error) {
        console.error('[CLEAR APPROVAL STATUS] Error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Internal server error', 
            error: error.message 
        });
    }
});

// PATCH /admin/ca/clear-approval-status/by-ids
app.patch('/admin/ca/clear-approval-status/by-ids', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ 
                success: false, 
                message: 'Access denied. Admin role required.' 
            });
        }

        const { assessmentIds, resetTo = 'draft' } = req.body;

        if (!assessmentIds || !Array.isArray(assessmentIds) || assessmentIds.length === 0) {
            return res.status(400).json({ 
                success: false, 
                message: 'An array of assessment IDs is required.' 
            });
        }

        const validIds = assessmentIds
            .filter(id => mongoose.Types.ObjectId.isValid(id))
            .map(id => new mongoose.Types.ObjectId(id));

        if (validIds.length === 0) {
            return res.status(400).json({ 
                success: false, 
                message: 'No valid IDs provided.' 
            });
        }

        const result = await ContinuousAssessment.updateMany(
            { 
                _id: { $in: validIds }, 
                isActive: true 
            },
            { 
                $set: { 
                    status: resetTo,
                    updatedAt: new Date()
                },
                $unset: { 
                    approvedBy: 1, 
                    approvedAt: 1 
                }
            }
        );

        res.json({
            success: true,
            message: `Successfully cleared approval status for ${result.modifiedCount} record(s).`,
            data: {
                requested: assessmentIds.length,
                validIds: validIds.length,
                found: result.matchedCount,
                modified: result.modifiedCount,
                resetTo
            }
        });

    } catch (error) {
        console.error('[CLEAR APPROVAL BY IDS] Error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Internal server error', 
            error: error.message 
        });
    }
});
// ============================================
// GET TEACHER CA SUBJECTS COUNT
// Endpoint: GET /teacher/ca/subjects-count

app.get('/teacher/ca/subjects-count', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'teacher') {
            return res.status(403).json({ 
                success: false, 
                message: 'Access denied. Teacher role required.' 
            });
        }

        const teacherId = req.user.id;
        const { termId, sessionId, countStatus } = req.query; // ✅ Added countStatus param

        // 1. Get total subjects assigned to this teacher
        const totalAssignments = await TeacherAssignment.countDocuments({
            teacher_id: teacherId,
            isActive: true
        });

        // 2. Use centralized term/session resolver
        const resolved = await resolveTermAndSession(termId, sessionId);

        // 3. Build filter
        const termFilter = {};
        if (termId && mongoose.Types.ObjectId.isValid(termId)) {
            termFilter.termId = new mongoose.Types.ObjectId(termId);
        } else if (resolved.termId) {
            termFilter.termId = new mongoose.Types.ObjectId(resolved.termId);
        }

        if (sessionId && mongoose.Types.ObjectId.isValid(sessionId)) {
            termFilter.sessionId = new mongoose.Types.ObjectId(sessionId);
        } else if (resolved.sessionId) {
            termFilter.sessionId = resolved.sessionId;
        }

        // ✅ Determine which status to count (default: 'approved')
        const statusToCount = countStatus || 'approved';
        termFilter.status = statusToCount;

        // 4. Get count of unique class-subject combinations
        const caResult = await ContinuousAssessment.aggregate([
            {
                $match: {
                    teacherId: new mongoose.Types.ObjectId(teacherId),
                    ...termFilter
                }
            },
            {
                $group: {
                    _id: {
                        classId: '$classId',
                        subjectId: '$subjectId'
                    }
                }
            },
            { $count: 'total' }
        ]);

        const completedSubjects = caResult.length > 0 ? caResult[0].total : 0;
        const pendingSubjects = Math.max(0, totalAssignments - completedSubjects);

        res.status(200).json({
            success: true,
            data: {
                totalSubjects: totalAssignments,
                completedSubjects: completedSubjects,
                pendingSubjects: pendingSubjects,
                statusCounted: statusToCount // ✅ Show what status was counted
            },
            debug: {
                termName: resolved.termName,
                sessionName: resolved.sessionName,
                termId: termFilter.termId,
                sessionId: termFilter.sessionId
            }
        });

    } catch (error) {
        console.error('[CA SUBJECTS COUNT] Error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Failed to get CA subjects count' 
        });
    }
});

// Add this after your authenticateToken middleware
const validateObjectId = (req, res, next) => {
    const id = req.params.id;
    if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ 
            success: false, 
            message: 'Invalid ID format.' 
        });
    }
    next();
};

// ===================================================================
// *** FIX: RE-VERIFY OLD APPROVALS ***
// ===================================================================
app.post('/admin/ca/verify-approvals', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        const { termId, sessionId, classId, subjectId, dryRun = true } = req.body;

        // Resolve term/session
        const resolved = await resolveTermAndSession(termId, sessionId);

        // Build query for CA entries that might need fixing
        const query = {
            status: { $ne: 'approved' } // Get non-approved entries
        };

        if (resolved.termId) query.termId = resolved.termId;
        if (resolved.sessionId) query.sessionId = resolved.sessionId;
        if (classId) query.classId = classId;
        if (subjectId) query.subjectId = subjectId;

        const nonApprovedEntries = await ContinuousAssessment.find(query)
            .populate('studentId', 'firstName lastName admissionNumber')
            .populate('classId', 'name')
            .populate('subjectId', 'name')
            .populate('teacherId', 'firstName lastName')
            .sort({ updatedAt: -1 });

        if (nonApprovedEntries.length === 0) {
            return res.json({
                success: true,
                message: 'No non-approved CA entries found for the specified filters.',
                data: {
                    checked: 0,
                    needsApproval: 0,
                    fixed: 0,
                    entries: []
                }
            });
        }

        // In dry run mode, just return what WOULD be fixed
        if (dryRun) {
            return res.json({
                success: true,
                message: `DRY RUN: Found ${nonApprovedEntries.length} non-approved entries.`,
                data: {
                    checked: nonApprovedEntries.length,
                    needsApproval: nonApprovedEntries.length,
                    fixed: 0,
                    termName: resolved.termName,
                    sessionName: resolved.sessionName,
                    entries: nonApprovedEntries.map(e => ({
                        id: e._id,
                        student: `${e.studentId?.firstName} ${e.studentId?.lastName}`,
                        admissionNumber: e.studentId?.admissionNumber,
                        class: e.classId?.name,
                        subject: e.subjectId?.name,
                        teacher: `${e.teacherId?.firstName} ${e.teacherId?.lastName}`,
                        currentStatus: e.status,
                        totalScore: e.totalScore,
                        grade: e.grade,
                        updatedAt: e.updatedAt
                    }))
                }
            });
        }

        // Actually fix the entries
        const result = await ContinuousAssessment.updateMany(
            { _id: { $in: nonApprovedEntries.map(e => e._id) } },
            {
                $set: {
                    status: 'approved',
                    approvedBy: req.user.id,
                    approvedAt: new Date()
                }
            }
        );

        console.log(`[VERIFY APPROVALS] Fixed ${result.modifiedCount} entries for term: ${resolved.termName}`);

        res.json({
            success: true,
            message: `Successfully approved ${result.modifiedCount} entries.`,
            data: {
                checked: nonApprovedEntries.length,
                needsApproval: nonApprovedEntries.length,
                fixed: result.modifiedCount,
                termName: resolved.termName,
                sessionName: resolved.sessionName
            }
        });

    } catch (error) {
        console.error('[VERIFY APPROVALS] Error:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});


// ===================================================================
// *** ADMIN CA TEACHER PROGRESS ROUTE ***
// ===================================================================

// GET /admin/ca/teacher-progress
// Returns CA completion status for all teachers and their assigned subjects
// ===================================================================
// *** ADMIN CA TEACHER PROGRESS ROUTE ***
// ===================================================================

// GET /admin/ca/teacher-progress
// Returns CA completion status for all teachers and their assigned subjects
app.get('/admin/ca/teacher-progress', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ 
                success: false, 
                message: 'Access denied. Admin role required.' 
            });
        }

        const { termId, sessionId, classId } = req.query;

        // 1. Get active term/session if not specified
        let term, session;

        if (termId) {
            term = await Term.findById(termId);
        }
        if (!term) {
            term = await Term.findOne({ status: 'active', isActive: true });
        }
        if (!term) {
            term = await Term.findOne({ isActive: true }).sort({ startDate: -1 });
        }

        if (sessionId) {
            session = await Session.findById(sessionId);
        }
        if (!session && term) {
            session = term.session ? await Session.findById(term.session) : null;
        }
        if (!session) {
            session = await Session.findOne({ isActive: true }).sort({ name: -1 });
        }

        if (!session) {
            return res.status(400).json({ 
                success: false, 
                message: 'No session found. Please create a session first.' 
            });
        }

        // 2. Get all active teacher assignments
        const assignmentQuery = { isActive: true };
        if (classId) assignmentQuery.class_id = classId;

        const assignments = await TeacherAssignment.find(assignmentQuery)
            .populate('teacher_id', 'firstName lastName email username phone')
            .populate('class_id', 'name level section')
            .populate('subject_id', 'name code')
            .sort({ 'teacher_id.firstName': 1, 'teacher_id.lastName': 1 });

        if (assignments.length === 0) {
            return res.json({
                success: true,
                data: {
                    summary: {
                        totalTeachers: 0,
                        teachersWithCA: 0,
                        totalAssignments: 0,
                        assignmentsWithCA: 0,
                        completionPercentage: 0
                    },
                    termInfo: null,
                    sessionInfo: null,
                    teachers: []
                }
            });
        }

        // 3. Get CA entries for this term/session
        const caQuery = {
            termId: term._id,
            sessionId: session._id
        };

        const caEntries = await ContinuousAssessment.find(caQuery)
    .select('teacherId classId subjectId studentId createdAt updatedAt');
       // 4. Build CA lookup map: "teacherId::classId::subjectId" -> { students, latestTime }
const caMap = {};
caEntries.forEach(ca => {
    const key = `${ca.teacherId}::${ca.classId}::${ca.subjectId}`;
    if (!caMap[key]) {
        caMap[key] = {
            students: new Set(),
            latestTime: null
        };
    }
    caMap[key].students.add(ca.studentId.toString());
    
    // Track the latest timestamp for this teacher/class/subject combination
    const entryTime = ca.updatedAt || ca.createdAt;
    if (entryTime && (!caMap[key].latestTime || new Date(entryTime) > new Date(caMap[key].latestTime))) {
        caMap[key].latestTime = entryTime;
    }
});

        // 5. Get student counts per class for context
        const classIds = [...new Set(
            assignments
                .map(a => a.class_id)
                .filter(c => c != null)  // ✅ FIX: Filter out nulls
                .map(c => c._id.toString())
        )];
        const studentCounts = classIds.length > 0 ? await Student.aggregate([
            { $match: { classId: { $in: classIds.map(id => new mongoose.Types.ObjectId(id)) } } },
            { $group: { _id: '$classId', count: { $sum: 1 } } }
        ]) : [];
        const studentCountMap = {};
        studentCounts.forEach(sc => {
            studentCountMap[sc._id.toString()] = sc.count;
        });

        // 6. Group assignments by teacher and build response
        const teacherMap = new Map();

        assignments.forEach(assignment => {
            // ✅ FIX: Safely access populated fields - skip if null
            const teacher = assignment.teacher_id;
            const cls = assignment.class_id;
            const subject = assignment.subject_id;

            // Skip this assignment if any required reference is null
            if (!teacher || !cls || !subject) {
                console.log(`[ADMIN CA PROGRESS] Skipping assignment ${assignment._id}: missing teacher/class/subject reference`);
                return;
            }

            const teacherId = teacher._id.toString();
            const classId = cls._id.toString();
            const subjectId = subject._id.toString();

            const caKey = `${teacherId}::${classId}::${subjectId}`;
const caData = caMap[caKey];
const studentsWithCA = caData ? caData.students.size : 0;
const totalStudentsInClass = studentCountMap[classId] || 0;
const hasCA = studentsWithCA > 0;
const lastLoadedAt = caData ? caData.latestTime : null;

            if (!teacherMap.has(teacherId)) {
                teacherMap.set(teacherId, {
                    teacherId: teacher._id,
                    teacherName: `${teacher.firstName || ''} ${teacher.lastName || ''}`.trim(),
                    firstName: teacher.firstName || '',
                    lastName: teacher.lastName || '',
                    email: teacher.email || '',
                    username: teacher.username || '',
                    phone: teacher.phone || '',
                    totalAssignments: 0,
                    filledAssignments: 0,
                    subjects: []
                });
            }

            const teacherData = teacherMap.get(teacherId);
            teacherData.totalAssignments++;
            if (hasCA) teacherData.filledAssignments++;

         teacherData.subjects.push({
    assignmentId: assignment._id,
    classId: cls._id,
    className: cls.name || 'Unknown',
    classLevel: cls.level || '',
    classSection: cls.section || '',
    subjectId: subject._id,
    subjectName: subject.name || 'Unknown',
    subjectCode: subject.code || '',
    hasCA: hasCA,
    studentsWithCA: studentsWithCA,
    totalStudentsInClass: totalStudentsInClass,
   caPercentage: totalStudentsInClass > 0 
    ? Math.min(Math.round((studentsWithCA / totalStudentsInClass) * 100), 100) 
    : 0,
    lastLoadedAt: lastLoadedAt
});
        });

        // 7. Calculate completion percentages
        const teachers = Array.from(teacherMap.values()).map(teacher => ({
            ...teacher,
            completionPercentage: teacher.totalAssignments > 0
                ? Math.round((teacher.filledAssignments / teacher.totalAssignments) * 100)
                : 0
        }));

        // 8. Calculate summary
        const totalTeachers = teachers.length;
        const teachersWithCA = teachers.filter(t => t.filledAssignments > 0).length;
        const totalAssignments = assignments.length;
        const validAssignments = assignments.filter(a => a.teacher_id != null && a.class_id != null && a.subject_id != null);
       const assignmentsWithCA = validAssignments.filter(a => {
    const key = `${a.teacher_id._id}::${a.class_id._id}::${a.subject_id._id}`;
    return caMap[key] && caMap[key].students.size > 0;
}).length;
        const completionPercentage = totalAssignments > 0
            ? Math.round((assignmentsWithCA / totalAssignments) * 100)
            : 0;

        // 9. Sort teachers: those with incomplete CA first, then by name
        teachers.sort((a, b) => {
            // Incomplete first
            if (a.completionPercentage < 100 && b.completionPercentage === 100) return -1;
            if (a.completionPercentage === 100 && b.completionPercentage < 100) return 1;
            // Then by percentage ascending (least complete first)
            if (a.completionPercentage !== b.completionPercentage) {
                return a.completionPercentage - b.completionPercentage;
            }
            // Then by name
            return a.teacherName.localeCompare(b.teacherName);
        });

        console.log(`[ADMIN CA TEACHER PROGRESS] Term: ${term?.name}, Session: ${session?.name}, Teachers: ${totalTeachers}, Completion: ${completionPercentage}%`);

        res.json({
            success: true,
            data: {
                summary: {
                    totalTeachers,
                    teachersWithCA,
                    teachersWithoutCA: totalTeachers - teachersWithCA,
                    totalAssignments: validAssignments.length,
                    assignmentsWithCA,
                    assignmentsWithoutCA: validAssignments.length - assignmentsWithCA,
                    completionPercentage
                },
                termInfo: term ? {
                    id: term._id,
                    name: term.name,
                    status: term.status
                } : null,
                sessionInfo: session ? {
                    id: session._id,
                    name: session.name
                } : null,
                teachers
            }
        });

    } catch (error) {
        console.error('[ADMIN CA TEACHER PROGRESS] Error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Internal server error', 
            error: error.message 
        });
    }
});

// Submit CA for approval
app.put('/continuous-assessments/:id/submit', authenticateToken, async (req, res) => {
    try {
        if (!['admin', 'teacher'].includes(req.user.role)) {
            return res.status(403).json({ success: false, message: 'Access denied.' });
        }

        const assessment = await ContinuousAssessment.findById(req.params.id);
        if (!assessment) {
            return res.status(404).json({ success: false, message: 'Assessment not found' });
        }

        if (req.user.role === 'teacher' && assessment.teacherId.toString() !== req.user.id) {
            return res.status(403).json({ success: false, message: 'You can only submit your own assessments.' });
        }

        assessment.status = 'submitted';
        await assessment.save();

        await assessment.populate(['studentId', 'subjectId']);

        res.json({ 
            success: true, 
            message: 'Assessment submitted for approval',
            data: assessment 
        });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// Approve CA
// Approve CA - FIXED
// Approve CA - FIXED
app.put('/continuous-assessments/:id/approve', authenticateToken, validateObjectId, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        console.log(`[APPROVE CA] Attempting to approve ID: ${req.params.id}`);

        const assessment = await ContinuousAssessment.findById(req.params.id);
        if (!assessment) {
            console.log(`[APPROVE CA] Assessment not found for ID: ${req.params.id}`);
            return res.status(404).json({ success: false, message: 'Assessment not found' });
        }

        console.log(`[APPROVE CA] Before update - ID: ${assessment._id}, Status: ${assessment.status}`);

        assessment.status = 'approved';
        assessment.approvedBy = req.user.id;
        assessment.approvedAt = new Date();
        
        await assessment.save();
        
        // Verify the save actually worked
        const verification = await ContinuousAssessment.findById(req.params.id);
        console.log(`[APPROVE CA] After update - ID: ${verification._id}, Status: ${verification.status}`);

        if (verification.status !== 'approved') {
            console.error(`[APPROVE CA] ERROR - Status not updated! Expected: approved, Got: ${verification.status}`);
            return res.status(500).json({ 
                success: false, 
                message: 'Failed to update assessment status. Please try again.' 
            });
        }

        await verification.populate(['studentId', 'subjectId', 'approvedBy']);

        res.json({ 
            success: true, 
            message: 'Assessment approved',
            data: verification 
        });
    } catch (error) {
        console.error('[APPROVE CA] Error:', error);
        
        // Handle CastError specifically
        if (error.name === 'CastError') {
            return res.status(400).json({ 
                success: false, 
                message: 'Invalid assessment ID format.' 
            });
        }
        
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// Unapprove CA - FIXED (using $unset instead of undefined)
// Unapprove CA - FIXED
app.put('/continuous-assessments/:id/unapprove', authenticateToken, validateObjectId, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        console.log(`[UNAPPROVE CA] Attempting to unapprove ID: ${req.params.id}`);

        const assessment = await ContinuousAssessment.findById(req.params.id);
        if (!assessment) {
            console.log(`[UNAPPROVE CA] Assessment not found for ID: ${req.params.id}`);
            return res.status(404).json({ success: false, message: 'Assessment not found' });
        }

        if (assessment.status !== 'approved') {
            return res.status(400).json({ success: false, message: 'Only approved assessments can be unapproved.' });
        }

        console.log(`[UNAPPROVE CA] Before update - ID: ${assessment._id}, Status: ${assessment.status}`);

        // FIXED: Use updateOne with correct $unset syntax (use 1, not "")
        const updateResult = await ContinuousAssessment.updateOne(
            { _id: req.params.id },
            { 
                $set: { status: 'submitted' },
                $unset: { approvedBy: 1, approvedAt: 1 }  // FIX: Changed "" to 1
            }
        );

        if (updateResult.modifiedCount === 0) {
            console.error('[UNAPPROVE CA] ERROR - No documents modified!');
            return res.status(500).json({ 
                success: false, 
                message: 'Failed to update assessment. Please try again.' 
            });
        }

        // Verify the update worked
        const verification = await ContinuousAssessment.findById(req.params.id);
        console.log(`[UNAPPROVE CA] After update - ID: ${verification._id}, Status: ${verification.status}`);

        if (verification.status !== 'submitted') {
            console.error(`[UNAPPROVE CA] ERROR - Status not updated! Expected: submitted, Got: ${verification.status}`);
            return res.status(500).json({ 
                success: false, 
                message: 'Failed to update assessment status.' 
            });
        }

        await verification.populate(['studentId', 'subjectId']);

        res.json({ 
            success: true, 
            message: 'Assessment unapproved successfully',
            data: verification 
        });
    } catch (error) {
        console.error('[UNAPPROVE CA] Error:', error);
        
        // Handle CastError specifically
        if (error.name === 'CastError') {
            return res.status(400).json({ 
                success: false, 
                message: 'Invalid assessment ID format.' 
            });
        }
        
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

app.post('/continuous-assessments/bulk/unapprove', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ 
                success: false, 
                message: 'Access denied. Admin role required.' 
            });
        }

        const { ids, classId, subjectId, termId, sessionId } = req.body;

        // Build query - can use IDs array OR filters
        const query = { 
            status: 'approved',
            isActive: true 
        };

        if (ids && Array.isArray(ids) && ids.length > 0) {
            // Validate all IDs
            const validIds = ids.filter(id => mongoose.Types.ObjectId.isValid(id));
            if (validIds.length === 0) {
                return res.status(400).json({ 
                    success: false, 
                    message: 'No valid IDs provided.' 
                });
            }
            query._id = { $in: validIds };
        } else {
            // Use filters instead of IDs
            if (classId) query.classId = classId;
            if (subjectId) query.subjectId = subjectId;
            if (termId) query.termId = termId;
            if (sessionId) query.sessionId = sessionId;
        }

        console.log(`[BULK UNAPPROVE] Query:`, JSON.stringify(query, null, 2));

        // Count how many will be affected
        const countBefore = await ContinuousAssessment.countDocuments(query);

        if (countBefore === 0) {
            return res.status(404).json({ 
                success: false, 
                message: 'No approved assessments found matching your criteria.' 
            });
        }

        // Perform the bulk update
        const updateResult = await ContinuousAssessment.updateMany(
            query,
            { 
                $set: { status: 'submitted' },
                $unset: { approvedBy: 1, approvedAt: 1 }
            }
        );

        // Verify the update
        const countAfter = await ContinuousAssessment.countDocuments({
            _id: query._id ? { $in: query._id.$in } : undefined,
            classId: query.classId,
            subjectId: query.subjectId,
            termId: query.termId,
            sessionId: query.sessionId,
            status: 'submitted'
        });

        console.log(`[BULK UNAPPROVE] Results:`, {
            found: countBefore,
            modified: updateResult.modifiedCount,
            nowSubmitted: countAfter
        });

        res.json({ 
            success: true, 
            message: `Successfully unapproved ${updateResult.modifiedCount} assessment(s). They are now in "submitted" status.`,
            data: {
                requested: ids ? ids.length : 'filtered',
                found: countBefore,
                modified: updateResult.modifiedCount,
                nowInSubmittedStatus: countAfter
            }
        });

    } catch (error) {
        console.error('[BULK UNAPPROVE] Error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Internal server error', 
            error: error.message 
        });
    }
});

// Delete CA
app.delete('/continuous-assessments/:id', authenticateToken, async (req, res) => {
    try {
        const assessment = await ContinuousAssessment.findById(req.params.id);
        if (!assessment) {
            return res.status(404).json({ success: false, message: 'Assessment not found' });
        }

        if (req.user.role === 'teacher' && assessment.teacherId.toString() !== req.user.id) {
            return res.status(403).json({ success: false, message: 'You can only delete your own assessments.' });
        }

        if (assessment.status === 'approved') {
            return res.status(400).json({ success: false, message: 'Cannot delete approved assessment.' });
        }

        await ContinuousAssessment.findByIdAndDelete(req.params.id);
        res.json({ success: true, message: 'Assessment deleted successfully' });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// ===================================================================
// *** PRINCIPAL COMMENTS ROUTES ***
// ===================================================================

// Get principal comments
app.get('/principal-comments', authenticateToken, async (req, res) => {
    try {
        const { termId, sessionId, studentId, classId } = req.query;
        const query = { isActive: true };

        if (termId) query.termId = termId;
        if (sessionId) query.sessionId = sessionId;
        if (studentId) query.studentId = studentId;

        const comments = await PrincipalComment.find(query)
            .populate('studentId', 'firstName lastName admissionNumber')
            .populate('termId', 'name')
            .populate('sessionId', 'name')
            .populate('suggestedBy', 'firstName lastName')
            .populate('approvedBy', 'name')
            .sort({ createdAt: -1 });

        // Filter by class if classId is provided
        let filteredComments = comments;
        if (classId) {
            const studentsInClass = await Student.find({ classId }).select('_id');
            const studentIds = studentsInClass.map(s => s._id);
            filteredComments = comments.filter(c => studentIds.includes(c.studentId._id));
        }

        res.json({ success: true, data: filteredComments });
    } catch (error) {
        console.error('Error fetching principal comments:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// Get single principal comment
app.get('/principal-comments/:id', authenticateToken, async (req, res) => {
    try {
        const comment = await PrincipalComment.findById(req.params.id)
            .populate('studentId', 'firstName lastName admissionNumber classId')
            .populate('termId', 'name')
            .populate('sessionId', 'name')
            .populate('suggestedBy', 'firstName lastName')
            .populate('approvedBy', 'name');

        if (!comment) {
            return res.status(404).json({ success: false, message: 'Comment not found' });
        }

        res.json({ success: true, data: comment });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// Create or update principal comment
app.post('/principal-comments', authenticateToken, async (req, res) => {
    try {
        if (!['admin', 'teacher'].includes(req.user.role)) {
            return res.status(403).json({ success: false, message: 'Access denied.' });
        }

        const { studentId, termId, sessionId, comment, classTeacherComment } = req.body;

        if (!studentId || !termId || !sessionId || !comment) {
            return res.status(400).json({ 
                success: false, 
                message: 'Student, Term, Session, and Comment are required.' 
            });
        }

        const existingComment = await PrincipalComment.findOne({
            studentId,
            termId,
            sessionId
        });

        let principalComment;
        if (existingComment) {
            existingComment.comment = comment;
            if (classTeacherComment) existingComment.classTeacherComment = classTeacherComment;
            if (req.user.role === 'teacher') existingComment.suggestedBy = req.user.id;
            if (req.user.role === 'admin') existingComment.approvedBy = req.user.id;
            
            await existingComment.save();
            principalComment = existingComment;
        } else {
            principalComment = new PrincipalComment({
                studentId,
                termId,
                sessionId,
                comment,
                classTeacherComment: classTeacherComment || '',
                suggestedBy: req.user.role === 'teacher' ? req.user.id : null,
                approvedBy: req.user.role === 'admin' ? req.user.id : null
            });
            await principalComment.save();
        }

        await principalComment.populate(['studentId', 'termId', 'sessionId', 'suggestedBy', 'approvedBy']);

        res.status(201).json({ 
            success: true, 
            message: existingComment ? 'Comment updated successfully' : 'Comment created successfully',
            data: principalComment 
        });
    } catch (error) {
        console.error('Error creating principal comment:', error);
        if (error.code === 11000) {
            return res.status(400).json({ success: false, message: 'Comment already exists for this student and term.' });
        }
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// Generate auto comments for students based on performance
app.post('/principal-comments/generate', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        const { termId, sessionId, classId } = req.body;

        if (!termId || !sessionId) {
            return res.status(400).json({ 
                success: false, 
                message: 'Term and Session are required.' 
            });
        }

        const query = { termId, sessionId, status: 'approved' };
        if (classId) query.classId = classId;

        const assessments = await ContinuousAssessment.find(query)
            .populate('studentId', 'firstName lastName admissionNumber');

        // Group by student and calculate average
        const studentAverages = {};
        assessments.forEach(assessment => {
            const studentId = assessment.studentId._id.toString();
            if (!studentAverages[studentId]) {
                studentAverages[studentId] = {
                    studentId: assessment.studentId,
                    totalScore: 0,
                    count: 0
                };
            }
            studentAverages[studentId].totalScore += assessment.totalScore;
            studentAverages[studentId].count++;
        });

        const results = [];

        for (const [studentId, data] of Object.entries(studentAverages)) {
            const average = Math.round(data.totalScore / data.count);
            const studentName = `${data.studentId.firstName} ${data.studentId.lastName}`;
            const autoComment = generatePrincipalComment(average, studentName);

            // Check if comment exists
            const existingComment = await PrincipalComment.findOne({
                studentId: data.studentId._id,
                termId,
                sessionId
            });

            if (existingComment) {
                existingComment.comment = autoComment;
                await existingComment.save();
                results.push({ studentId, action: 'updated', average, comment: autoComment });
            } else {
                const comment = new PrincipalComment({
                    studentId: data.studentId._id,
                    termId,
                    sessionId,
                    comment: autoComment,
                    approvedBy: req.user.id
                });
                await comment.save();
                results.push({ studentId, action: 'created', average, comment: autoComment });
            }
        }

        res.json({
            success: true,
            message: `Generated comments for ${results.length} students`,
            data: results
        });
    } catch (error) {
        console.error('Error generating principal comments:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// Delete principal comment
app.delete('/principal-comments/:id', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        await PrincipalComment.findByIdAndDelete(req.params.id);
        res.json({ success: true, message: 'Comment deleted successfully' });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// ===================================================================
// *** TEACHER COMMENTS ROUTES ***
// ===================================================================

// GET - Get all teacher comments (admin view with filters)
app.get('/teacher-comments', authenticateToken, async (req, res) => {
    try {
        const { 
            classId, subjectId, teacherId, studentId, 
            termId, sessionId, status, search,
            page = 1, limit = 50 
        } = req.query;

        const query = { isActive: true };

        // Role-based filtering
        if (req.user.role === 'teacher') {
            query.teacherId = req.user.id;
        } else if (!['admin'].includes(req.user.role)) {
            return res.status(403).json({ success: false, message: 'Access denied.' });
        }

        // Apply filters
        if (classId) query.classId = classId;
        if (subjectId) query.subjectId = subjectId;
        if (teacherId && req.user.role === 'admin') query.teacherId = teacherId;
        if (studentId) query.studentId = studentId;
        if (termId) query.termId = termId;
        if (sessionId) query.sessionId = sessionId;
        if (status) query.status = status;

        // Search filter
        let searchFilter = {};
        if (search) {
            const students = await Student.find({
                $or: [
                    { firstName: { $regex: search, $options: 'i' } },
                    { lastName: { $regex: search, $options: 'i' } },
                    { admissionNumber: { $regex: search, $options: 'i' } }
                ]
            }).select('_id');
            
            const studentIds = students.map(s => s._id);
            if (studentIds.length > 0) {
                searchFilter = { studentId: { $in: studentIds } };
            } else {
                // No students match search, return empty
                return res.json({
                    success: true,
                    data: [],
                    pagination: { page: 1, limit: parseInt(limit), total: 0, pages: 0 }
                });
            }
        }

        const finalQuery = { ...query, ...searchFilter };
        const skip = (page - 1) * limit;

        const [comments, total] = await Promise.all([
            TeacherComment.find(finalQuery)
                .populate('studentId', 'firstName lastName admissionNumber gender')
                .populate('classId', 'name level section')
                .populate('subjectId', 'name code')
                .populate('teacherId', 'firstName lastName')
                .populate('termId', 'name')
                .populate('sessionId', 'name')
                .populate('approvedBy', 'name')
                .sort({ updatedAt: -1 })
                .skip(skip)
                .limit(parseInt(limit)),
            TeacherComment.countDocuments(finalQuery)
        ]);

        // Format the response
        const formattedComments = comments.map(c => ({
            id: c._id,
            studentId: c.studentId,
            studentName: c.studentId ? `${c.studentId.firstName} ${c.studentId.lastName}` : 'Unknown',
            admissionNumber: c.studentId ? c.studentId.admissionNumber : '',
            classId: c.classId,
            className: c.classId ? `${c.classId.name} ${c.classId.section || ''}`.trim() : 'Unknown',
            classLevel: c.classId ? c.classId.level : '',
            subjectId: c.subjectId,
            subjectName: c.subjectId ? c.subjectId.name : 'Unknown',
            subjectCode: c.subjectId ? c.subjectId.code : '',
            teacherId: c.teacherId,
            teacherName: c.teacherId ? `${c.teacherId.firstName} ${c.teacherId.lastName}` : 'Unknown',
            termId: c.termId,
            termName: c.termId ? c.termId.name : '',
            sessionId: c.sessionId,
            sessionName: c.sessionId ? c.sessionId.name : '',
            comment: c.comment,
            effortRating: c.effortRating,
            behaviourRating: c.behaviourRating,
            status: c.status,
            submittedAt: c.submittedAt,
            approvedBy: c.approvedBy,
            approvedAt: c.approvedAt,
            createdAt: c.createdAt,
            updatedAt: c.updatedAt
        }));

        res.json({
            success: true,
            data: formattedComments,
            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total,
                pages: Math.ceil(total / limit)
            }
        });
    } catch (error) {
        console.error('[TEACHER COMMENTS] Error fetching comments:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// GET - Get comments by class
app.get('/teacher-comments/class/:classId', authenticateToken, async (req, res) => {
    try {
        const { classId } = req.params;
        const { subjectId, termId, sessionId, status } = req.query;

        if (!['admin', 'teacher'].includes(req.user.role)) {
            return res.status(403).json({ success: false, message: 'Access denied.' });
        }

        const query = { classId, isActive: true };

        if (req.user.role === 'teacher') {
            query.teacherId = req.user.id;
        }
        if (subjectId) query.subjectId = subjectId;
        if (termId) query.termId = termId;
        if (sessionId) query.sessionId = sessionId;
        if (status) query.status = status;

        const comments = await TeacherComment.find(query)
            .populate('studentId', 'firstName lastName admissionNumber gender')
            .populate('subjectId', 'name code')
            .populate('teacherId', 'firstName lastName')
            .populate('termId', 'name')
            .populate('sessionId', 'name')
            .sort({ 'studentId.lastName': 1, 'studentId.firstName': 1, 'subjectId.name': 1 });

        // Group by student for easier frontend display
        const groupedByStudent = {};
        comments.forEach(c => {
            const studentId = c.studentId._id.toString();
            if (!groupedByStudent[studentId]) {
                groupedByStudent[studentId] = {
                    studentId: c.studentId._id,
                    studentName: `${c.studentId.firstName} ${c.studentId.lastName}`,
                    admissionNumber: c.studentId.admissionNumber,
                    gender: c.studentId.gender,
                    comments: []
                };
            }
            groupedByStudent[studentId].comments.push({
                id: c._id,
                subjectId: c.subjectId._id,
                subjectName: c.subjectId.name,
                subjectCode: c.subjectId.code,
                teacherName: `${c.teacherId.firstName} ${c.teacherId.lastName}`,
                comment: c.comment,
                effortRating: c.effortRating,
                behaviourRating: c.behaviourRating,
                status: c.status
            });
        });

        res.json({
            success: true,
            data: Object.values(groupedByStudent),
            summary: {
                totalStudents: Object.keys(groupedByStudent).length,
                totalComments: comments.length,
                byStatus: {
                    draft: comments.filter(c => c.status === 'draft').length,
                    submitted: comments.filter(c => c.status === 'submitted').length,
                    approved: comments.filter(c => c.status === 'approved').length
                }
            }
        });
    } catch (error) {
        console.error('[TEACHER COMMENTS] Error fetching class comments:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// GET - Get comments by student (for report card)
app.get('/teacher-comments/student/:studentId', authenticateToken, async (req, res) => {
    try {
        const { studentId } = req.params;
        const { classId, termId, sessionId, status } = req.query;

        // Students can only view their own comments
        if (req.user.role === 'student' && req.user.id !== studentId) {
            return res.status(403).json({ success: false, message: 'Access denied.' });
        }

        const query = { studentId, isActive: true };

        // Only show approved comments to students
        if (req.user.role === 'student') {
            query.status = 'approved';
        } else if (status) {
            query.status = status;
        }

        if (classId) query.classId = classId;
        if (termId) query.termId = termId;
        if (sessionId) query.sessionId = sessionId;

        const comments = await TeacherComment.find(query)
            .populate('subjectId', 'name code')
            .populate('teacherId', 'firstName lastName')
            .populate('termId', 'name')
            .populate('sessionId', 'name')
            .sort({ 'subjectId.name': 1 });

        res.json({
            success: true,
            data: comments.map(c => ({
                id: c._id,
                subjectId: c.subjectId._id,
                subjectName: c.subjectId.name,
                subjectCode: c.subjectId.code,
                teacherName: `${c.teacherId.firstName} ${c.teacherId.lastName}`,
                comment: c.comment,
                effortRating: c.effortRating,
                behaviourRating: c.behaviourRating,
                status: c.status,
                termName: c.termId ? c.termId.name : '',
                sessionName: c.sessionId ? c.sessionId.name : ''
            }))
        });
    } catch (error) {
        console.error('[TEACHER COMMENTS] Error fetching student comments:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// GET - Get single teacher comment
app.get('/teacher-comments/:id', authenticateToken, async (req, res) => {
    try {
        const comment = await TeacherComment.findById(req.params.id)
            .populate('studentId', 'firstName lastName admissionNumber gender classId')
            .populate('classId', 'name level section')
            .populate('subjectId', 'name code')
            .populate('teacherId', 'firstName lastName')
            .populate('termId', 'name')
            .populate('sessionId', 'name')
            .populate('approvedBy', 'name');

        if (!comment) {
            return res.status(404).json({ success: false, message: 'Comment not found' });
        }

        // Teachers can only view their own comments
        if (req.user.role === 'teacher' && comment.teacherId._id.toString() !== req.user.id) {
            return res.status(403).json({ success: false, message: 'Access denied.' });
        }

        res.json({ success: true, data: comment });
    } catch (error) {
        console.error('[TEACHER COMMENTS] Error fetching comment:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// POST - Create teacher comment
app.post('/teacher-comments', authenticateToken, async (req, res) => {
    try {
        if (!['admin', 'teacher'].includes(req.user.role)) {
            return res.status(403).json({ success: false, message: 'Access denied.' });
        }

        const { 
            studentId, classId, subjectId, termId, sessionId,
            comment, effortRating, behaviourRating, status
        } = req.body;

        // Validate required fields
        if (!studentId || !classId || !subjectId || !termId || !sessionId || !comment) {
            return res.status(400).json({ 
                success: false, 
                message: 'Student, Class, Subject, Term, Session, and Comment are required.' 
            });
        }

        // For teachers, verify assignment
        if (req.user.role === 'teacher') {
            const assignment = await TeacherAssignment.findOne({
                teacher_id: req.user.id,
                class_id: classId,
                subject_id: subjectId,
                isActive: true
            });

            if (!assignment) {
                return res.status(403).json({ 
                    success: false, 
                    message: 'Access denied. You are not assigned to this class and subject combination.' 
                });
            }
        }

        // Validate student exists and is in the class
        const student = await Student.findOne({ _id: studentId, classId });
        if (!student) {
            return res.status(404).json({ 
                success: false, 
                message: 'Student not found or not enrolled in this class.' 
            });
        }

        // Validate effort and behaviour ratings
        const validRatings = ['excellent', 'very_good', 'good', 'fair', 'poor', ''];
        if (effortRating && !validRatings.includes(effortRating)) {
            return res.status(400).json({ success: false, message: 'Invalid effort rating.' });
        }
        if (behaviourRating && !validRatings.includes(behaviourRating)) {
            return res.status(400).json({ success: false, message: 'Invalid behaviour rating.' });
        }

        // Check for existing comment (upsert)
        const existingComment = await TeacherComment.findOne({
            studentId,
            classId,
            subjectId,
            termId,
            sessionId
        });

        if (existingComment) {
            // Cannot modify approved comments
            if (existingComment.status === 'approved') {
                return res.status(400).json({ 
                    success: false, 
                    message: 'Cannot modify approved comment. Contact admin to make changes.' 
                });
            }

            // Update existing
            existingComment.comment = comment;
            existingComment.effortRating = effortRating || '';
            existingComment.behaviourRating = behaviourRating || '';
            existingComment.status = status === 'submitted' ? 'submitted' : 'draft';
            
            if (status === 'submitted') {
                existingComment.submittedAt = new Date();
            }

            if (req.user.role === 'teacher') {
                existingComment.teacherId = req.user.id;
            }

            await existingComment.save();
            await existingComment.populate(['studentId', 'classId', 'subjectId', 'teacherId', 'termId', 'sessionId']);

            return res.json({
                success: true,
                message: 'Comment updated successfully',
                data: existingComment
            });
        }

        // Create new comment
        const teacherId = req.user.role === 'teacher' ? req.user.id : req.body.teacherId;
        
        if (!teacherId) {
            return res.status(400).json({ success: false, message: 'Teacher ID is required.' });
        }

        const newComment = new TeacherComment({
            studentId,
            classId,
            subjectId,
            teacherId,
            termId,
            sessionId,
            comment,
            effortRating: effortRating || '',
            behaviourRating: behaviourRating || '',
            status: status === 'submitted' ? 'submitted' : 'draft',
            submittedAt: status === 'submitted' ? new Date() : null
        });

        await newComment.save();
        await newComment.populate(['studentId', 'classId', 'subjectId', 'teacherId', 'termId', 'sessionId']);

        res.status(201).json({
            success: true,
            message: 'Comment created successfully',
            data: newComment
        });
    } catch (error) {
        console.error('[TEACHER COMMENTS] Error creating comment:', error);
        if (error.code === 11000) {
            return res.status(400).json({ 
                success: false, 
                message: 'Comment already exists for this student and subject in this term.' 
            });
        }
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// POST - Bulk create/update teacher comments
app.post('/teacher-comments/bulk', authenticateToken, async (req, res) => {
    try {
        if (!['admin', 'teacher'].includes(req.user.role)) {
            return res.status(403).json({ success: false, message: 'Access denied.' });
        }

        const { classId, subjectId, termId, sessionId, comments } = req.body;

        if (!classId || !subjectId || !termId || !sessionId) {
            return res.status(400).json({ 
                success: false, 
                message: 'Class, Subject, Term, and Session are required.' 
            });
        }

        if (!comments || !Array.isArray(comments) || comments.length === 0) {
            return res.status(400).json({ 
                success: false, 
                message: 'Comments array is required.' 
            });
        }

        // For teachers, verify assignment
        if (req.user.role === 'teacher') {
            const assignment = await TeacherAssignment.findOne({
                teacher_id: req.user.id,
                class_id: classId,
                subject_id: subjectId,
                isActive: true
            });

            if (!assignment) {
                return res.status(403).json({ 
                    success: false, 
                    message: 'Access denied. You are not assigned to this class and subject combination.' 
                });
            }
        }

        // Get all students in this class for validation
        const classStudents = await Student.find({ classId }).select('_id');
        const classStudentIds = new Set(classStudents.map(s => s._id.toString()));

        const results = [];
        const errors = [];
        let createdCount = 0;
        let updatedCount = 0;
        let skippedCount = 0;

        for (const item of comments) {
            try {
                if (!item.studentId) {
                    errors.push({ studentId: 'missing', message: 'Student ID is required' });
                    continue;
                }

                // Verify student belongs to this class
                if (!classStudentIds.has(item.studentId.toString())) {
                    errors.push({ studentId: item.studentId, message: 'Student not in this class' });
                    skippedCount++;
                    continue;
                }

                // Check for existing approved comment
                const existingApproved = await TeacherComment.findOne({
                    studentId: item.studentId,
                    classId,
                    subjectId,
                    termId,
                    sessionId,
                    status: 'approved'
                });

                if (existingApproved) {
                    errors.push({ studentId: item.studentId, message: 'Comment already approved - cannot modify' });
                    skippedCount++;
                    continue;
                }

                const existingComment = await TeacherComment.findOne({
                    studentId: item.studentId,
                    classId,
                    subjectId,
                    termId,
                    sessionId
                });

                if (existingComment) {
                    existingComment.comment = item.comment || '';
                    existingComment.effortRating = item.effortRating || '';
                    existingComment.behaviourRating = item.behaviourRating || '';
                    existingComment.status = 'draft';
                    if (req.user.role === 'teacher') existingComment.teacherId = req.user.id;
                    await existingComment.save();
                    updatedCount++;
                    results.push({ studentId: item.studentId, action: 'updated' });
                } else {
                    const teacherId = req.user.role === 'teacher' ? req.user.id : item.teacherId;
                    
                    const newComment = new TeacherComment({
                        studentId: item.studentId,
                        classId,
                        subjectId,
                        teacherId,
                        termId,
                        sessionId,
                        comment: item.comment || '',
                        effortRating: item.effortRating || '',
                        behaviourRating: item.behaviourRating || '',
                        status: 'draft'
                    });
                    await newComment.save();
                    createdCount++;
                    results.push({ studentId: item.studentId, action: 'created' });
                }
            } catch (error) {
                errors.push({ studentId: item.studentId, message: error.message });
            }
        }

        res.json({
            success: true,
            message: `Bulk comment operation completed`,
            data: {
                summary: {
                    total: comments.length,
                    created: createdCount,
                    updated: updatedCount,
                    skipped: skippedCount,
                    errors: errors.length
                },
                results,
                errors: errors.length > 0 ? errors : undefined
            }
        });
    } catch (error) {
        console.error('[TEACHER COMMENTS] Error bulk creating comments:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// PUT - Update teacher comment
app.put('/teacher-comments/:id', authenticateToken, async (req, res) => {
    try {
        const comment = await TeacherComment.findById(req.params.id);

        if (!comment) {
            return res.status(404).json({ success: false, message: 'Comment not found' });
        }

        // Teachers can only update their own comments
        if (req.user.role === 'teacher' && comment.teacherId.toString() !== req.user.id) {
            return res.status(403).json({ success: false, message: 'You can only update your own comments.' });
        }

        // Cannot modify approved comments
        if (comment.status === 'approved') {
            return res.status(400).json({ 
                success: false, 
                message: 'Cannot modify approved comment. Contact admin to make changes.' 
            });
        }

        const { comment: newComment, effortRating, behaviourRating, status } = req.body;

        // Validate ratings
        const validRatings = ['excellent', 'very_good', 'good', 'fair', 'poor', ''];
        if (effortRating !== undefined && !validRatings.includes(effortRating)) {
            return res.status(400).json({ success: false, message: 'Invalid effort rating.' });
        }
        if (behaviourRating !== undefined && !validRatings.includes(behaviourRating)) {
            return res.status(400).json({ success: false, message: 'Invalid behaviour rating.' });
        }

        if (newComment !== undefined) comment.comment = newComment;
        if (effortRating !== undefined) comment.effortRating = effortRating;
        if (behaviourRating !== undefined) comment.behaviourRating = behaviourRating;

        // Handle status change
        if (status === 'submitted' && comment.status === 'draft') {
            comment.status = 'submitted';
            comment.submittedAt = new Date();
        }

        await comment.save();
        await comment.populate(['studentId', 'classId', 'subjectId', 'teacherId', 'termId', 'sessionId']);

        res.json({
            success: true,
            message: 'Comment updated successfully',
            data: comment
        });
    } catch (error) {
        console.error('[TEACHER COMMENTS] Error updating comment:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// DELETE - Delete teacher comment
app.delete('/teacher-comments/:id', authenticateToken, async (req, res) => {
    try {
        const comment = await TeacherComment.findById(req.params.id);

        if (!comment) {
            return res.status(404).json({ success: false, message: 'Comment not found' });
        }

        // Teachers can only delete their own comments
        if (req.user.role === 'teacher') {
            if (comment.teacherId.toString() !== req.user.id) {
                return res.status(403).json({ success: false, message: 'You can only delete your own comments.' });
            }
            // Cannot delete approved comments
            if (comment.status === 'approved') {
                return res.status(400).json({ 
                    success: false, 
                    message: 'Cannot delete approved comment. Contact admin.' 
                });
            }
        }

        // Soft delete
        comment.isActive = false;
        await comment.save();

        res.json({ 
            success: true, 
            message: 'Comment deleted successfully' 
        });
    } catch (error) {
        console.error('[TEACHER COMMENTS] Error deleting comment:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// PUT - Submit comments for approval (by class/subject)
app.put('/teacher-comments/submit/:classId/:subjectId', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'teacher') {
            return res.status(403).json({ success: false, message: 'Access denied. Teacher role required.' });
        }

        const { classId, subjectId } = req.params;
        const { termId, sessionId } = req.body;

        // Verify teacher assignment
        const assignment = await TeacherAssignment.findOne({
            teacher_id: req.user.id,
            class_id: classId,
            subject_id: subjectId,
            isActive: true
        });

        if (!assignment) {
            return res.status(403).json({ 
                success: false, 
                message: 'Access denied. You are not assigned to this class and subject combination.' 
            });
        }

        const query = {
            teacherId: req.user.id,
            classId,
            subjectId,
            status: 'draft',
            isActive: true
        };

        if (termId) query.termId = termId;
        if (sessionId) query.sessionId = sessionId;

        const result = await TeacherComment.updateMany(query, { 
            status: 'submitted',
            submittedAt: new Date()
        });

        res.json({ 
            success: true, 
            message: `${result.modifiedCount} comment(s) submitted for approval`,
            data: {
                submitted: result.modifiedCount
            }
        });
    } catch (error) {
        console.error('[TEACHER COMMENTS] Error submitting comments:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// PUT - Approve teacher comment (admin only)
// PUT - Approve teacher comment (admin only)
// PUT - Approve teacher comment (admin only)
// PUT - Approve teacher comment (admin only) - FIXED
app.put('/teacher-comments/:id/approve', authenticateToken, validateObjectId, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        console.log(`[APPROVE TEACHER COMMENT] Attempting to approve ID: ${req.params.id}`);

        const comment = await TeacherComment.findById(req.params.id);
        if (!comment) {
            console.log(`[APPROVE TEACHER COMMENT] Comment not found for ID: ${req.params.id}`);
            return res.status(404).json({ success: false, message: 'Comment not found' });
        }

        // Update fields on the Mongoose document
        comment.status = 'approved';
        comment.approvedBy = req.user.id;
        comment.approvedAt = new Date();
        
        await comment.save();

        // Verify save worked
        const verification = await TeacherComment.findById(req.params.id);
        if (verification.status !== 'approved') {
            console.error(`[APPROVE TEACHER COMMENT] ERROR - Status not updated!`);
            return res.status(500).json({ 
                success: false, 
                message: 'Failed to approve comment. Please try again.' 
            });
        }

        await verification.populate(['studentId', 'subjectId', 'teacherId', 'approvedBy']);

        console.log(`[APPROVE TEACHER COMMENT] Successfully approved comment for student: ${verification.studentId?.firstName} ${verification.studentId?.lastName}`);

        res.json({ 
            success: true, 
            message: 'Comment approved',
            data: verification 
        });
    } catch (error) {
        console.error('[APPROVE TEACHER COMMENT] Error:', error);
        
        // Handle CastError specifically
        if (error.name === 'CastError') {
            return res.status(400).json({ 
                success: false, 
                message: 'Invalid comment ID format.' 
            });
        }
        
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// PUT - Unapprove teacher comment (admin only)
// PUT - Unapprove teacher comment (admin only) - FIXED
app.put('/teacher-comments/:id/unapprove', authenticateToken, validateObjectId, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        console.log(`[UNAPPROVE TEACHER COMMENT] Attempting to unapprove ID: ${req.params.id}`);

        const comment = await TeacherComment.findById(req.params.id);
        if (!comment) {
            console.log(`[UNAPPROVE TEACHER COMMENT] Comment not found for ID: ${req.params.id}`);
            return res.status(404).json({ success: false, message: 'Comment not found' });
        }

        if (comment.status !== 'approved') {
            return res.status(400).json({ success: false, message: 'Only approved comments can be unapproved.' });
        }

        console.log(`[UNAPPROVE TEACHER COMMENT] Before update - Status: ${comment.status}`);

        // FIXED: Use updateOne with correct $unset syntax
        const updateResult = await TeacherComment.updateOne(
            { _id: req.params.id },
            { 
                $set: { status: 'submitted' },
                $unset: { approvedBy: 1, approvedAt: 1 }  // FIX: Changed from undefined to proper $unset
            }
        );

        if (updateResult.modifiedCount === 0) {
            console.error('[UNAPPROVE TEACHER COMMENT] ERROR - No documents modified!');
            return res.status(500).json({ 
                success: false, 
                message: 'Failed to unapprove comment. Please try again.' 
            });
        }

        // Re-fetch to ensure clean data after unsetting
        const updatedComment = await TeacherComment.findById(req.params.id)
            .populate(['studentId', 'subjectId', 'teacherId']);

        console.log(`[UNAPPROVE TEACHER COMMENT] After update - Status: ${updatedComment.status}`);

        res.json({ 
            success: true, 
            message: 'Comment unapproved successfully',
            data: updatedComment 
        });
    } catch (error) {
        console.error('[UNAPPROVE TEACHER COMMENT] Error:', error);
        
        // Handle CastError specifically
        if (error.name === 'CastError') {
            return res.status(400).json({ 
                success: false, 
                message: 'Invalid comment ID format.' 
            });
        }
        
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// POST - Bulk re-approve assessments (admin only)
// POST - Bulk re-approve assessments (admin only)
app.post('/continuous-assessments/bulk/reapprove', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        const { ids } = req.body;

        if (!ids || !Array.isArray(ids) || ids.length === 0) {
            return res.status(400).json({ 
                success: false, 
                message: 'IDs array is required.' 
            });
        }

        // Validate all IDs first
        const validIds = ids.filter(id => mongoose.Types.ObjectId.isValid(id));
        
        if (validIds.length === 0) {
            return res.status(400).json({ 
                success: false, 
                message: 'No valid IDs provided.' 
            });
        }

        console.log(`[BULK RE-APPROVE] Attempting to re-approve ${validIds.length} assessments`);

        // Find all valid, non-approved assessments
        const assessments = await ContinuousAssessment.find({
            _id: { $in: validIds },
            status: { $ne: 'approved' }
        });

        if (assessments.length === 0) {
            return res.status(404).json({ 
                success: false, 
                message: 'No valid assessments found to re-approve.' 
            });
        }

        // Update all at once
        const result = await ContinuousAssessment.updateMany(
            { 
                _id: { $in: assessments.map(a => a._id) },
                status: { $ne: 'approved' }
            },
            { 
                $set: { 
                    status: 'approved',
                    approvedBy: req.user.id,
                    approvedAt: new Date()
                }
            }
        );

        console.log(`[BULK RE-APPROVE] Successfully re-approved ${result.modifiedCount} assessments`);

        res.json({ 
            success: true, 
            message: `Successfully re-approved ${result.modifiedCount} assessments`,
            data: {
                requested: ids.length,
                validIds: validIds.length,
                recordsAffected: result.modifiedCount  // ✅ CHANGED from 'approved' to 'recordsAffected'
            }
        });
    } catch (error) {
        console.error('[BULK RE-APPROVE] Error:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// POST - Bulk re-approve teacher comments (admin only)
app.post('/teacher-comments/bulk/reapprove', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        const { ids } = req.body;

        if (!ids || !Array.isArray(ids) || ids.length === 0) {
            return res.status(400).json({ 
                success: false, 
                message: 'IDs array is required.' 
            });
        }

        // Validate all IDs first
        const validIds = ids.filter(id => mongoose.Types.ObjectId.isValid(id));
        
        if (validIds.length === 0) {
            return res.status(400).json({ 
                success: false, 
                message: 'No valid IDs provided.' 
            });
        }

        console.log(`[BULK RE-APPROVE COMMENTS] Attempting to re-approve ${validIds.length} comments`);

        const result = await TeacherComment.updateMany(
            { 
                _id: { $in: validIds },
                status: { $ne: 'approved' }
            },
            { 
                $set: { 
                    status: 'approved',
                    approvedBy: req.user.id,
                    approvedAt: new Date()
                }
            }
        );

        console.log(`[BULK RE-APPROVE COMMENTS] Successfully re-approved ${result.modifiedCount} comments`);

        res.json({ 
            success: true, 
            message: `Successfully re-approved ${result.modifiedCount} comments`,
            data: {
                requested: ids.length,
                validIds: validIds.length,
                approved: result.modifiedCount
            }
        });
    } catch (error) {
        console.error('[BULK RE-APPROVE COMMENTS] Error:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// Add these BEFORE your authenticated routes in backend


// ===================================================================
// *** PUBLIC ROUTES (No Auth Required) ***
// ===================================================================

// Public terms endpoint (for result checking page)
app.get('/public/terms', async (req, res) => {
    try {
        const { sessionId, status } = req.query;
        const query = { isActive: true };

        if (sessionId) query.session = sessionId;
        if (status) query.status = status;

        const terms = await Term.find(query)
            .populate('session', 'name')
            .sort({ startDate: -1 });

        res.json({ success: true, data: terms });
    } catch (error) {
        console.error('Error fetching terms:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
});

// Public sessions endpoint (for result checking page)
app.get('/public/sessions', async (req, res) => {
    try {
        const sessions = await Session.find({ isActive: true }).sort({ name: -1 });
        res.json({ success: true, data: sessions });
    } catch (error) {
        console.error('Error fetching sessions:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
});

// GET - Get students for comment entry (teacher's assigned class only)
app.get('/teacher/comments/:classId/:subjectId/students', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'teacher') {
            return res.status(403).json({ success: false, message: 'Access denied. Teacher role required.' });
        }

        const { classId, subjectId } = req.params;
        const { termId, sessionId } = req.query;

        // Verify teacher assignment
        const assignment = await TeacherAssignment.findOne({
            teacher_id: req.user.id,
            class_id: classId,
            subject_id: subjectId,
            isActive: true
        });

        if (!assignment) {
            return res.status(403).json({ 
                success: false, 
                message: 'Access denied. You are not assigned to this class and subject combination.' 
            });
        }

        // Get students in the class
                     const students = await Student.find({ classId, isDeleted: { $ne: true } })
            .select('firstName lastName admissionNumber gender')
            .sort({ lastName: 1, firstName: 1 });

        if (students.length === 0) {
            return res.json({
                success: true,
                data: [],
                classInfo: null,
                subjectInfo: null,
                message: 'No students found in this class.'
            });
        }

        // Get class and subject details
        const classInfo = await Class.findById(classId).select('name level section session');
        const subjectInfo = await Subject.findById(subjectId).select('name code');

        // Determine term and session
        let term, session;

        if (termId) {
            term = await Term.findById(termId);
        }
        if (!term) {
            term = await Term.findOne({ status: 'active', isActive: true });
        }
        if (!term) {
            term = await Term.findOne({ isActive: true }).sort({ startDate: -1 });
        }

        if (sessionId) {
            session = await Session.findById(sessionId);
        }
        if (!session && term) {
            session = term.session ? await Session.findById(term.session) : null;
        }
        if (!session) {
            session = await Session.findOne({ isActive: true }).sort({ name: -1 });
        }

        // Get existing comments for these students
        const studentIds = students.map(s => s._id);
        const existingComments = await TeacherComment.find({
            studentId: { $in: studentIds },
            classId,
            subjectId,
            termId: term ? term._id : null,
            sessionId: session ? session._id : null
        });

        // Create a map for quick lookup
        const commentMap = {};
        existingComments.forEach(c => {
            commentMap[c.studentId.toString()] = c;
        });

        // Combine student data with existing comments
        const studentsWithComments = students.map(student => {
            const existing = commentMap[student._id.toString()];
            return {
                studentId: student._id,
                firstName: student.firstName,
                lastName: student.lastName,
                admissionNumber: student.admissionNumber,
                gender: student.gender,
                existingComment: existing ? {
                    id: existing._id,
                    comment: existing.comment,
                    effortRating: existing.effortRating,
                    behaviourRating: existing.behaviourRating,
                    status: existing.status
                } : null
            };
        });

        res.json({
            success: true,
            data: studentsWithComments,
            classInfo,
            subjectInfo,
            termInfo: term ? {
                id: term._id,
                name: term.name,
                status: term.status
            } : null,
            sessionInfo: session ? {
                id: session._id,
                name: session.name
            } : null,
            stats: {
                totalStudents: students.length,
                withComments: existingComments.length,
                withoutComments: students.length - existingComments.length
            }
        });
    } catch (error) {
        console.error('[TEACHER COMMENTS STUDENTS] Error:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// GET - Get teacher comments stats
app.get('/teacher-comments/stats', authenticateToken, async (req, res) => {
    try {
        const { termId, sessionId } = req.query;

        const query = { isActive: true };

        if (req.user.role === 'teacher') {
            query.teacherId = req.user.id;
        }
        if (termId) query.termId = termId;
        if (sessionId) query.sessionId = sessionId;

        const stats = await TeacherComment.aggregate([
            { $match: query },
            {
                $group: {
                    _id: null,
                    total: { $sum: 1 },
                    draft: { $sum: { $cond: [{ $eq: ['$status', 'draft'] }, 1, 0] } },
                    submitted: { $sum: { $cond: [{ $eq: ['$status', 'submitted'] }, 1, 0] } },
                    approved: { $sum: { $cond: [{ $eq: ['$status', 'approved'] }, 1, 0] } },
                    studentsWithComments: { $addToSet: '$studentId' }
                }
            }
        ]);

        const result = stats.length > 0 ? stats[0] : {
            total: 0,
            draft: 0,
            submitted: 0,
            approved: 0,
            studentsWithComments: []
        };

        res.json({
            success: true,
            data: {
                total: result.total,
                draft: result.draft,
                submitted: result.submitted,
                approved: result.approved,
                uniqueStudents: result.studentsWithComments ? result.studentsWithComments.length : 0
            }
        });
    } catch (error) {
        console.error('[TEACHER COMMENTS STATS] Error:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// ===================================================================
// *** END OF TEACHER COMMENTS ROUTES ***
// ===================================================================

// ===================================================================
// *** REPORT CARD / RESULTS ROUTES ***
// ===================================================================

// Get student report card
app.get('/report-cards/student/:studentId', authenticateToken, async (req, res) => {
    try {
        const { studentId } = req.params;
        const { termId, sessionId } = req.query;

        if (req.user.role === 'student' && req.user.id !== studentId) {
            return res.status(403).json({ success: false, message: 'Access denied.' });
        }

        const student = await Student.findById(studentId)
            .populate('classId', 'name level section teacherId');

        if (!student) {
            return res.status(404).json({ success: false, message: 'Student not found' });
        }

        // Get active term/session if not specified
        let term, session;
        
        if (termId) {
            term = await Term.findById(termId).populate('session', 'name');
        } else {
            term = await Term.findOne({ status: 'active', isActive: true }).populate('session', 'name');
        }

        if (!term) {
            term = await Term.findOne({ isActive: true }).sort({ startDate: -1 }).populate('session', 'name');
        }

        if (!term) {
            return res.status(404).json({ success: false, message: 'No active term found' });
        }

        session = sessionId ? await Session.findById(sessionId) : term.session;

        // Get all approved assessments for this student in this term
        const assessments = await ContinuousAssessment.find({
            studentId,
            termId: term._id,
            sessionId: session._id,
            status: 'approved'
        })
            .populate('subjectId', 'name code')
            .populate('teacherId', 'firstName lastName');

        // Get principal comment
        let principalComment = await PrincipalComment.findOne({
            studentId,
            termId: term._id,
            sessionId: session._id
        });

        // Calculate statistics
        const totalScore = assessments.reduce((sum, a) => sum + a.totalScore, 0);
        const averageScore = assessments.length > 0 ? Math.round(totalScore / assessments.length * 100) / 100 : 0;

        // Calculate position in class
        const classStudents = await Student.find({ classId: student.classId });
        const classStudentIds = classStudents.map(s => s._id);

        const allClassAssessments = await ContinuousAssessment.find({
            studentId: { $in: classStudentIds },
            termId: term._id,
            sessionId: session._id,
            status: 'approved'
        });

        const studentAverages = {};
        allClassAssessments.forEach(a => {
            if (!studentAverages[a.studentId]) {
                studentAverages[a.studentId] = { total: 0, count: 0 };
            }
            studentAverages[a.studentId].total += a.totalScore;
            studentAverages[a.studentId].count++;
        });

        const classAverages = Object.entries(studentAverages).map(([id, data]) => ({
            studentId: id,
            average: data.count > 0 ? data.total / data.count : 0
        }));

        classAverages.sort((a, b) => b.average - a.average);
        const position = classAverages.findIndex(a => a.studentId.toString() === studentId) + 1;

        res.json({
            success: true,
            data: {
                student: {
                    _id: student._id,
                    firstName: student.firstName,
                    lastName: student.lastName,
                    admissionNumber: student.admissionNumber,
                    gender: student.gender,
                    class: student.classId
                },
                term: {
                    _id: term._id,
                    name: term.name,
                    startDate: term.startDate,
                    endDate: term.endDate,
                    nextTermBegins: term.nextTermBegins
                },
                session: {
                    _id: session._id,
                    name: session.name,
                    startDate: session.startDate,
                    endDate: session.endDate
                },
                subjects: assessments.map(a => ({
                    _id: a._id,
                    subject: a.subjectId,
                    teacher: a.teacherId,
                    testScore: a.testScore,
                    noteTakingScore: a.noteTakingScore,
                    assignmentScore: a.assignmentScore,
                    totalCA: a.totalCA,
                    examScore: a.examScore,
                    totalScore: a.totalScore,
                    grade: a.grade,
                    remark: a.remark
                })),
                statistics: {
                    totalSubjects: assessments.length,
                    totalScore,
                    averageScore,
                    position,
                    totalInClass: classAverages.length
                },
                principalComment: principalComment ? principalComment.comment : '',
                classTeacherComment: principalComment ? principalComment.classTeacherComment : ''
            }
        });
    } catch (error) {
        console.error('Error fetching report card:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// GET - Get result access status for a logged-in student (for dashboard display)
app.get('/student/result-access-status', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'student') {
            return res.status(403).json({ 
                success: false, 
                message: 'Access denied. Student role required.' 
            });
        }

        const student = await Student.findById(req.user.id)
            .populate('classId', 'name level section resultAccessBlocked resultBlockReason');

        if (!student) {
            return res.status(404).json({ 
                success: false, 
                message: 'Student not found' 
            });
        }

        const resultStatus = {
            canAccess: true,
            studentBlocked: false,
            classBlocked: false,
            scheduleActive: false,
            scheduleStatus: null,
            scheduleDetails: null,
            blockReason: null
        };

        // Check student block
        if (student.resultAccessBlocked) {
            resultStatus.canAccess = false;
            resultStatus.studentBlocked = true;
            resultStatus.blockReason = student.resultBlockReason;
        }

        // Check class block
        if (student.classId && student.classId.resultAccessBlocked) {
            resultStatus.canAccess = false;
            resultStatus.classBlocked = true;
            resultStatus.blockReason = student.classId.resultBlockReason;
        }

        // Check schedule
        const activeTerm = await Term.findOne({ status: 'active', isActive: true });
        if (activeTerm) {
            const schedule = await ResultAccessSchedule.findOne({
                termId: activeTerm._id,
                isActive: true
            });

            if (schedule) {
                resultStatus.scheduleActive = true;
                const now = new Date();
                const startTime = new Date(schedule.resultStartTime);
                const deadline = new Date(schedule.resultDeadline);

                let scheduleStatus = 'active';
                let timeRemaining = null;

                if (now < startTime) {
                    scheduleStatus = 'before_start';
                    resultStatus.canAccess = false;
                    const diff = startTime - now;
                    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
                    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
                    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
                    timeRemaining = { days, hours, minutes };
                } else if (now > deadline) {
                    scheduleStatus = 'deadline_passed';
                    resultStatus.canAccess = false;
                    const diff = now - deadline;
                    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
                    timeRemaining = { daysSinceExpired: days };
                } else {
                    const diff = deadline - now;
                    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
                    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
                    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
                    timeRemaining = { days, hours, minutes };
                }

                resultStatus.scheduleStatus = scheduleStatus;
                resultStatus.scheduleDetails = {
                    resultStartTime: schedule.resultStartTime,
                    resultDeadline: schedule.resultDeadline,
                    message: schedule.message,
                    timeRemaining
                };
            }
        }

        res.json({
            success: true,
            data: resultStatus
        });
    } catch (error) {
        console.error('[STUDENT RESULT STATUS] Error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Internal server error', 
            error: error.message 
        });
    }
});

// Student check results (public-like endpoint with admission number and first name)
// Student check results (public-like endpoint with admission number and first name)
// Student check results (public-like endpoint with admission number and first name)
// WITH RESULT ACCESS BLOCKING AND SCHEDULE CHECKS
app.post('/student/check-results', checkPublicResultAccess, async (req, res) => {
    try {
        // If middleware already blocked access, response was already sent
        if (res.headersSent) return;

        const { admissionNumber, firstName, termId, sessionId } = req.body;

        if (!admissionNumber || !firstName) {
            return res.status(400).json({ 
                success: false, 
                message: 'Admission Number and First Name are required.' 
            });
        }

        // Use the student that was checked by middleware if available
        const student = req.checkedStudent || await Student.findOne({
            admissionNumber: { $regex: `^${admissionNumber.trim()}$`, $options: 'i' },
            firstName: { $regex: `^${firstName.trim()}$`, $options: 'i' },
            isDeleted: { $ne: true }
        }).populate('classId', 'name level section');

        if (!student) {
            return res.status(404).json({ 
                success: false, 
                message: 'Student not found. Please check your Admission Number and First Name.' 
            });
        }

        console.log(`[CHECK RESULTS] Student FOUND: ${student.firstName} ${student.lastName} (${student.admissionNumber})`);

        // Get active term/session if not specified
        let term = await Term.findOne({ status: 'active', isActive: true }).populate('session', 'name');
        
        if (!term) {
            term = await Term.findOne({ isActive: true }).sort({ startDate: -1 }).populate('session', 'name');
        }

        if (termId) {
            const specifiedTerm = await Term.findById(termId).populate('session', 'name');
            if (specifiedTerm) term = specifiedTerm;
        }

        if (!term) {
            return res.status(404).json({ success: false, message: 'No active term found' });
        }

        let session = term.session;
        if (sessionId) {
            const foundSession = await Session.findById(sessionId);
            if (foundSession) session = foundSession;
        }

        if (!session) {
            return res.status(404).json({ success: false, message: 'No valid session found.' });
        }

        // Get approved assessments only
        const assessments = await ContinuousAssessment.find({
            studentId: student._id,
            termId: term._id,
            sessionId: session._id,
            status: 'approved'
        })
            .populate('subjectId', 'name code')
            .populate('teacherId', 'firstName lastName');

        // Get principal comment
        const principalComment = await PrincipalComment.findOne({
            studentId: student._id,
            termId: term._id,
            sessionId: session._id
        });

        // Get class teacher comment
        let classTeacherComment = '';
        if (student.classId && term.name && session.name) {
            try {
                const ctComment = await ClassTeacherComment.findOne({
                    student_id: student._id,
                    class_id: student.classId,
                    term: term.name,
                    session: session.name,
                    isActive: true
                });
                if (ctComment) classTeacherComment = ctComment.comment;
            } catch (err) {
                // Silent fail
            }
        }

        // Get attendance
        let timesPresent = 0;
        let timesOpen = 0;
        try {
            const attendance = await Attendance.findOne({
                student_id: student._id,
                term: term.name,
                session: session.name
            });
            if (attendance) timesPresent = attendance.times_present || 0;
            
            const schoolOpenDays = await SchoolOpenDays.findOne({
                term_id: term._id,
                session_id: session._id
            });
            if (schoolOpenDays) timesOpen = schoolOpenDays.times_open || 0;
        } catch (err) {
            // Silent fail
        }

        // Calculate statistics
        const totalScore = assessments.reduce((sum, a) => sum + a.totalScore, 0);
        const averageScore = assessments.length > 0 ? Math.round(totalScore / assessments.length * 100) / 100 : 0;

        // Calculate position in class
        let position = 0;
        let totalInClass = 0;
        
        if (student.classId) {
            const classStudents = await Student.find({ classId: student.classId });
            const classStudentIds = classStudents.map(s => s._id);
            totalInClass = classStudents.length;

            const allClassAssessments = await ContinuousAssessment.find({
                studentId: { $in: classStudentIds },
                termId: term._id,
                sessionId: session._id,
                status: 'approved'
            });

            const studentAverages = {};
            allClassAssessments.forEach(a => {
                if (!studentAverages[a.studentId]) {
                    studentAverages[a.studentId] = { total: 0, count: 0 };
                }
                studentAverages[a.studentId].total += a.totalScore;
                studentAverages[a.studentId].count++;
            });

            const classAverages = Object.entries(studentAverages).map(([id, data]) => ({
                studentId: id,
                average: data.count > 0 ? data.total / data.count : 0
            }));

            classAverages.sort((a, b) => b.average - a.average);
            position = classAverages.findIndex(a => a.studentId.toString() === student._id.toString()) + 1;
        }

        console.log(`[CHECK RESULTS] Returning results for ${student.firstName} ${student.lastName}`);

        res.json({
            success: true,
            data: {
                student: {
                    firstName: student.firstName,
                    lastName: student.lastName,
                    admissionNumber: student.admissionNumber,
                    gender: student.gender,
                    class: student.classId
                },
                term: {
                    _id: term._id,
                    name: term.name,
                    startDate: term.startDate,
                    endDate: term.endDate,
                    nextTermBegins: term.nextTermBegins
                },
                session: {
                    _id: session._id,
                    name: session.name
                },
                subjects: assessments.map(a => ({
                    subject: a.subjectId,
                    teacher: a.teacherId,
                    testScore: a.testScore,
                    noteTakingScore: a.noteTakingScore,
                    assignmentScore: a.assignmentScore,
                    totalCA: a.totalCA,
                    examScore: a.examScore,
                    totalScore: a.totalScore,
                    grade: a.grade,
                    remark: a.remark
                })),
                statistics: {
                    totalSubjects: assessments.length,
                    totalScore,
                    averageScore,
                    position,
                    totalInClass
                },
                attendance: {
                    timesPresent,
                    timesOpen,
                    percentage: timesOpen > 0 ? Math.round((timesPresent / timesOpen) * 100) : 0
                },
                principalComment: principalComment ? principalComment.comment : '',
                classTeacherComment: classTeacherComment,
                // ✅ Include schedule info if available
                resultSchedule: req.resultSchedule || null
            }
        });
    } catch (error) {
        console.error('[CHECK RESULTS] Error:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// Get class report cards (admin/teacher view)
// Get class report cards (admin/teacher view) - FIXED NULL CRASH
app.get('/report-cards/class/:classId', authenticateToken, async (req, res) => {
    try {
        const { classId } = req.params;
        const { termId, sessionId } = req.query;

        if (!['admin', 'teacher'].includes(req.user.role)) {
            return res.status(403).json({ success: false, message: 'Access denied.' });
        }

        // ✅ FIX 1: Validate classId format to prevent CastError
        if (!mongoose.Types.ObjectId.isValid(classId)) {
            return res.status(400).json({ success: false, message: 'Invalid Class ID format.' });
        }

        const classData = await Class.findById(classId).populate('subjects', 'name code');
        if (!classData) {
            return res.status(404).json({ success: false, message: 'Class not found' });
        }

        // Get term/session
        let term = termId ? await Term.findById(termId).populate('session', 'name') 
                          : await Term.findOne({ status: 'active', isActive: true }).populate('session', 'name');
        
        if (!term) {
            term = await Term.findOne({ isActive: true }).sort({ startDate: -1 }).populate('session', 'name');
        }

        if (!term) {
            return res.status(404).json({ success: false, message: 'No term found' });
        }

        // ✅ FIX 2: Safely get session and prevent null._id crash
        let session = term.session; // Default to term's session
        if (sessionId) {
            const foundSession = await Session.findById(sessionId);
            if (foundSession) {
                session = foundSession; // Only override if valid session was found
            }
        }

        // ✅ FIX 3: Ensure we actually have a session before querying
        if (!session) {
            return res.status(404).json({ success: false, message: 'No valid session found. Please ensure a session is assigned to the term.' });
        }

        // Get all students in class
                const students = await Student.find({ classId, isDeleted: { $ne: true } })
            .select('firstName lastName admissionNumber gender')
            .sort({ lastName: 1, firstName: 1 });

        // Get all approved assessments for this class in this term (now safe!)
        const assessments = await ContinuousAssessment.find({
            classId,
            termId: term._id,
            sessionId: session._id, 
            status: 'approved'
        })
            .populate('studentId', 'firstName lastName admissionNumber')
            .populate('subjectId', 'name code');

        // Group assessments by student
        const studentAssessments = {};
        assessments.forEach(a => {
            const studentId = a.studentId._id.toString();
            if (!studentAssessments[studentId]) {
                studentAssessments[studentId] = {
                    student: a.studentId,
                    subjects: [],
                    totalScore: 0,
                    subjectCount: 0
                };
            }
            studentAssessments[studentId].subjects.push(a);
            studentAssessments[studentId].totalScore += a.totalScore;
            studentAssessments[studentId].subjectCount++;
        });

        // Calculate averages and positions
        const results = Object.values(studentAssessments).map(data => ({
            ...data,
            averageScore: data.subjectCount > 0 ? Math.round(data.totalScore / data.subjectCount * 100) / 100 : 0
        }));

        results.sort((a, b) => b.averageScore - a.averageScore);

        results.forEach((result, index) => {
            result.position = index + 1;
        });

        // Add students with no assessments
        students.forEach(student => {
            const studentId = student._id.toString();
            if (!studentAssessments[studentId]) {
                results.push({
                    student,
                    subjects: [],
                    totalScore: 0,
                    subjectCount: 0,
                    averageScore: 0,
                    position: results.length + 1
                });
            }
        });

        res.json({
            success: true,
            data: {
                class: classData,
                term,
                session,
                students: results,
                totalStudents: students.length,
                assessedStudents: results.filter(r => r.subjectCount > 0).length
            }
        });
    } catch (error) {
        console.error('Error fetching class report cards:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});


// ===================================================================
// *** INITIALIZE GRADING DATA ***
// ===================================================================

const initializeGradingData = async () => {
    try {
        // Create default session if none exists
        const sessionCount = await Session.countDocuments();
        if (sessionCount === 0) {
            const currentYear = new Date().getFullYear();
            const nextYear = currentYear + 1;
            
            await Session.create({
                name: `${currentYear}/${nextYear}`,
                startDate: new Date(currentYear, 8, 1), // September 1
                endDate: new Date(nextYear, 7, 31) // August 31
            });
            console.log('Default session created');
        }

        // Create default grading system if none exists
        const gradingCount = await GradingSystem.countDocuments();
        if (gradingCount === 0) {
            await GradingSystem.create({
                name: 'Standard Nigerian Grading',
                isDefault: true,
                grades: [
                    { grade: 'A', minScore: 70, maxScore: 100, remark: 'Excellent', description: 'Outstanding performance' },
                    { grade: 'B', minScore: 60, maxScore: 69, remark: 'Very Good', description: 'Above average performance' },
                    { grade: 'C', minScore: 50, maxScore: 59, remark: 'Good', description: 'Average performance' },
                    { grade: 'D', minScore: 40, maxScore: 49, remark: 'Fair', description: 'Below average performance' },
                    { grade: 'E', minScore: 30, maxScore: 39, remark: 'Poor', description: 'Poor performance' },
                    { grade: 'F', minScore: 0, maxScore: 29, remark: 'Fail', description: 'Failing performance' }
                ]
            });
            console.log('Default grading system created');
        }
    } catch (error) {
        console.error('Error initializing grading data:', error);
    }
};

// ===================================================================
// *** MIGRATION: Add lastLogin fields to existing Teacher documents ***
// ===================================================================
const migrateTeacherLoginFields = async () => {
    try {
        const result = await Teacher.updateMany(
            { lastLogin: { $exists: false } },
            { 
                $set: { 
                    lastLogin: null, 
                    lastLoginIP: '', 
                    lastLoginDevice: '' 
                } 
            }
        );

        if (result.modifiedCount > 0) {
            console.log(`[MIGRATION] Added login fields to ${result.modifiedCount} existing teacher(s)`);
        }
    } catch (error) {
        console.error('[MIGRATION] Error migrating teacher login fields:', error.message);
    }
};

// 11. Initialize Data and Start Server
const initializeData = async () => {
    try {
        // ✅ Run migration FIRST before anything else
        await migrateTeacherLoginFields();

        const adminExists = await Admin.findOne({ username: 'kerondadmin' });
        if (!adminExists) {
            const hashedPassword = await bcrypt.hash('500505@Datforte', 10);
            const admin = new Admin({ username: 'kerondadmin', password: hashedPassword, name: 'System Administrator' });
            await admin.save();
            console.log('Default admin created');
        }

        const subjectsExist = await Subject.findOne();
        if (!subjectsExist) {
            const subjects = [
                { name: 'Mathematics', code: 'MATH', classLevel: 'All' },
                { name: 'English', code: 'ENG', classLevel: 'All' },
                { name: 'Science', code: 'SCI', classLevel: 'All' },
                { name: 'History', code: 'HIST', classLevel: 'All' }
            ];
            await Subject.insertMany(subjects);
            console.log('Default subjects created');
        }

        await initializeGradingData();
    } catch (error) {
        console.error('Error initializing data:', error);
    }
};

app.patch('/students/:id/toggle-fees-access', authenticateToken, async (req, res) => {
    try {
        if (!['admin'].includes(req.user.role)) {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        const student = await Student.findById(req.params.id);
        if (!student) {
            return res.status(404).json({ success: false, message: 'Student not found' });
        }

        student.feesAccessGranted = !student.feesAccessGranted;
        await student.save();

        console.log(`[FEES ACCESS] ${student.feesAccessGranted ? 'Granted' : 'Revoked'} fees access for: ${student.firstName} ${student.lastName} (${student.admissionNumber})`);

        res.json({
            success: true,
            message: `Fees access ${student.feesAccessGranted ? 'granted' : 'revoked'} for ${student.firstName} ${student.lastName}`,
            data: {
                _id: student._id,
                firstName: student.firstName,
                lastName: student.lastName,
                admissionNumber: student.admissionNumber,
                owingFees: student.owingFees,
                feesAccessGranted: student.feesAccessGranted
            }
        });
    } catch (error) {
        console.error('[FEES ACCESS] Error:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

app.patch('/students/:id/toggle-owing', authenticateToken, async (req, res) => {
    try {
        if (!['admin'].includes(req.user.role)) {
            return res.status(403).json({ success: false, message: 'Access denied. Admin role required.' });
        }

        const student = await Student.findById(req.params.id);
        if (!student) {
            return res.status(404).json({ success: false, message: 'Student not found' });
        }

        student.owingFees = !student.owingFees;
        
        if (!student.owingFees) {
            student.feesAccessGranted = false;
        }
        
        await student.save();

        console.log(`[FEES STATUS] Student ${student.firstName} ${student.lastName} (${student.admissionNumber}) is now: ${student.owingFees ? 'OWING' : 'NOT OWING'}`);

        res.json({
            success: true,
            message: `${student.firstName} ${student.lastName} marked as ${student.owingFees ? 'owing fees' : 'fees cleared'}`,
            data: {
                _id: student._id,
                firstName: student.firstName,
                lastName: student.lastName,
                admissionNumber: student.admissionNumber,
                owingFees: student.owingFees,
                feesAccessGranted: student.feesAccessGranted
            }
        });
    } catch (error) {
        console.error('[FEES STATUS] Error:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// ===================================================================
// *** RESULT ACCESS BLOCK ROUTES - ADMIN ***
// ===================================================================

// PATCH - Toggle individual student result access
app.patch('/students/:id/toggle-result-access', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ 
                success: false, 
                message: 'Access denied. Admin role required.' 
            });
        }

        // ✅ FIX: Safely get reason - req.body might be undefined
        const reason = req.body?.reason || '';
        const student = await Student.findById(req.params.id);
        
        if (!student) {
            return res.status(404).json({ 
                success: false, 
                message: 'Student not found' 
            });
        }

        // Toggle the block status
        student.resultAccessBlocked = !student.resultAccessBlocked;
        
        if (student.resultAccessBlocked) {
            student.resultBlockReason = reason || 'Result access has been blocked by administration.';
            student.resultBlockedAt = new Date();
            student.resultBlockedBy = req.user.id;
        } else {
            student.resultBlockReason = '';
            student.resultBlockedAt = null;
            student.resultBlockedBy = null;
        }

        await student.save();

        const action = student.resultAccessBlocked ? 'BLOCKED' : 'UNBLOCKED';
        console.log(`[RESULT ACCESS] Student ${student.firstName} ${student.lastName} (${student.admissionNumber}) result access ${action}`);

        res.json({
            success: true,
            message: `Result access ${student.resultAccessBlocked ? 'blocked' : 'unblocked'} for ${student.firstName} ${student.lastName}`,
            data: {
                _id: student._id,
                firstName: student.firstName,
                lastName: student.lastName,
                admissionNumber: student.admissionNumber,
                resultAccessBlocked: student.resultAccessBlocked,
                resultBlockReason: student.resultBlockReason,
                resultBlockedAt: student.resultBlockedAt
            }
        });
    } catch (error) {
        console.error('[RESULT ACCESS] Error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Internal server error', 
            error: error.message 
        });
    }
});

// PATCH - Set student result block with reason (explicit set)
app.patch('/students/:id/block-result-access', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ 
                success: false, 
                message: 'Access denied. Admin role required.' 
            });
        }

        const { blocked, reason } = req.body;
        
        if (blocked === undefined) {
            return res.status(400).json({ 
                success: false, 
                message: 'blocked (true/false) is required.' 
            });
        }

        const student = await Student.findById(req.params.id);
        
        if (!student) {
            return res.status(404).json({ 
                success: false, 
                message: 'Student not found' 
            });
        }

        student.resultAccessBlocked = blocked;
        
        if (blocked) {
            student.resultBlockReason = reason || 'Result access has been blocked by administration.';
            student.resultBlockedAt = new Date();
            student.resultBlockedBy = req.user.id;
        } else {
            student.resultBlockReason = '';
            student.resultBlockedAt = null;
            student.resultBlockedBy = null;
        }

        await student.save();

        console.log(`[RESULT ACCESS] Student ${student.admissionNumber} result access set to: ${blocked ? 'BLOCKED' : 'UNBLOCKED'}`);

        res.json({
            success: true,
            message: `Result access ${blocked ? 'blocked' : 'unblocked'} for ${student.firstName} ${student.lastName}`,
            data: {
                _id: student._id,
                firstName: student.firstName,
                lastName: student.lastName,
                admissionNumber: student.admissionNumber,
                resultAccessBlocked: student.resultAccessBlocked,
                resultBlockReason: student.resultBlockReason,
                resultBlockedAt: student.resultBlockedAt
            }
        });
    } catch (error) {
        console.error('[RESULT ACCESS] Error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Internal server error', 
            error: error.message 
        });
    }
});

// PATCH - Toggle class result access
app.patch('/classes/:id/toggle-result-access', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ 
                success: false, 
                message: 'Access denied. Admin role required.' 
            });
        }

        // ✅ FIX: Safely get reason - req.body might be undefined
        const reason = req.body?.reason || '';
        const classData = await Class.findById(req.params.id);
        
        if (!classData) {
            return res.status(404).json({ 
                success: false, 
                message: 'Class not found' 
            });
        }

        classData.resultAccessBlocked = !classData.resultAccessBlocked;
        
        if (classData.resultAccessBlocked) {
            classData.resultBlockReason = reason || `Result access blocked for ${classData.name} ${classData.section || ''}.`;
            classData.resultBlockedAt = new Date();
            classData.resultBlockedBy = req.user.id;
        } else {
            classData.resultBlockReason = '';
            classData.resultBlockedAt = null;
            classData.resultBlockedBy = null;
        }

        await classData.save();

        const action = classData.resultAccessBlocked ? 'BLOCKED' : 'UNBLOCKED';
        const className = `${classData.name} ${classData.section || ''}`.trim();
        
        // Count affected students
        const affectedStudents = await Student.countDocuments({ 
            classId: classData._id, 
            isDeleted: { $ne: true } 
        });

        console.log(`[RESULT ACCESS] Class ${className} result access ${action}. Affects ${affectedStudents} student(s).`);

        res.json({
            success: true,
            message: `Result access ${classData.resultAccessBlocked ? 'blocked' : 'unblocked'} for ${className}`,
            data: {
                _id: classData._id,
                name: classData.name,
                section: classData.section,
                level: classData.level,
                resultAccessBlocked: classData.resultAccessBlocked,
                resultBlockReason: classData.resultBlockReason,
                resultBlockedAt: classData.resultBlockedAt,
                affectedStudents: affectedStudents
            }
        });
    } catch (error) {
        console.error('[RESULT ACCESS] Error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Internal server error', 
            error: error.message 
        });
    }
});

// PATCH - Set class result block with reason (explicit set)
app.patch('/classes/:id/block-result-access', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ 
                success: false, 
                message: 'Access denied. Admin role required.' 
            });
        }

        const { blocked, reason } = req.body;
        
        if (blocked === undefined) {
            return res.status(400).json({ 
                success: false, 
                message: 'blocked (true/false) is required.' 
            });
        }

        const classData = await Class.findById(req.params.id);
        
        if (!classData) {
            return res.status(404).json({ 
                success: false, 
                message: 'Class not found' 
            });
        }

        classData.resultAccessBlocked = blocked;
        
        if (blocked) {
            classData.resultBlockReason = reason || `Result access blocked for ${classData.name} ${classData.section || ''}.`;
            classData.resultBlockedAt = new Date();
            classData.resultBlockedBy = req.user.id;
        } else {
            classData.resultBlockReason = '';
            classData.resultBlockedAt = null;
            classData.resultBlockedBy = null;
        }

        await classData.save();

        const className = `${classData.name} ${classData.section || ''}`.trim();
        const affectedStudents = await Student.countDocuments({ 
            classId: classData._id, 
            isDeleted: { $ne: true } 
        });

        console.log(`[RESULT ACCESS] Class ${className} result access set to: ${blocked ? 'BLOCKED' : 'UNBLOCKED'}. Affects ${affectedStudents} student(s).`);

        res.json({
            success: true,
            message: `Result access ${blocked ? 'blocked' : 'unblocked'} for ${className}`,
            data: {
                _id: classData._id,
                name: classData.name,
                section: classData.section,
                level: classData.level,
                resultAccessBlocked: classData.resultAccessBlocked,
                resultBlockReason: classData.resultBlockReason,
                resultBlockedAt: classData.resultBlockedAt,
                affectedStudents: affectedStudents
            }
        });
    } catch (error) {
        console.error('[RESULT ACCESS] Error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Internal server error', 
            error: error.message 
        });
    }
});

// PATCH - Bulk block/unblock students by class
app.patch('/students/bulk-result-access', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ 
                success: false, 
                message: 'Access denied. Admin role required.' 
            });
        }

        const { classId, blocked, reason, studentIds } = req.body;

        if (blocked === undefined) {
            return res.status(400).json({ 
                success: false, 
                message: 'blocked (true/false) is required.' 
            });
        }

        let query = { isDeleted: { $ne: true } };
        
        if (classId) {
            query.classId = classId;
        }
        
        if (studentIds && Array.isArray(studentIds) && studentIds.length > 0) {
            query._id = { $in: studentIds };
        }

        const updateData = {
            resultAccessBlocked: blocked,
            resultBlockReason: blocked ? (reason || 'Result access blocked by administration.') : '',
            resultBlockedAt: blocked ? new Date() : null,
            resultBlockedBy: blocked ? req.user.id : null
        };

        const result = await Student.updateMany(query, { $set: updateData });

        console.log(`[RESULT ACCESS BULK] ${blocked ? 'Blocked' : 'Unblocked'} result access for ${result.modifiedCount} student(s)`);

        res.json({
            success: true,
            message: `Result access ${blocked ? 'blocked' : 'unblocked'} for ${result.modifiedCount} student(s)`,
            data: {
                modified: result.modifiedCount,
                matched: result.matchedCount
            }
        });
    } catch (error) {
        console.error('[RESULT ACCESS BULK] Error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Internal server error', 
            error: error.message 
        });
    }
});

// ===================================================================
// *** RESULT ACCESS SCHEDULE ROUTES ***
// ===================================================================

// GET - Get current result access schedule
app.get('/result-access-schedule', authenticateToken, async (req, res) => {
    try {
        const { termId, sessionId, includeInactive } = req.query;
        const query = {};

        if (termId) query.termId = termId;
        if (!includeInactive) query.isActive = true;

        let schedule = await ResultAccessSchedule.findOne(query)
            .populate('termId', 'name status')
            .populate('sessionId', 'name');

        // If no schedule found for specific term, try active term
        if (!schedule && !termId) {
            const activeTerm = await Term.findOne({ status: 'active', isActive: true });
            if (activeTerm) {
                schedule = await ResultAccessSchedule.findOne({
                    termId: activeTerm._id,
                    isActive: true
                }).populate('termId', 'name status').populate('sessionId', 'name');
            }
        }

        // Calculate current status
        let currentStatus = 'no_schedule';
        let timeRemaining = null;
        
        if (schedule) {
            const now = new Date();
            const startTime = new Date(schedule.resultStartTime);
            const deadline = new Date(schedule.resultDeadline);

            if (!schedule.isActive) {
                currentStatus = 'inactive';
            } else if (now < startTime) {
                currentStatus = 'before_start';
                const diff = startTime - now;
                const days = Math.floor(diff / (1000 * 60 * 60 * 24));
                const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
                const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
                timeRemaining = { days, hours, minutes, total: diff };
            } else if (now > deadline) {
                currentStatus = 'deadline_passed';
            } else {
                currentStatus = 'active';
                const diff = deadline - now;
                const days = Math.floor(diff / (1000 * 60 * 60 * 24));
                const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
                const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
                timeRemaining = { days, hours, minutes, total: diff };
            }
        }

        res.json({
            success: true,
            data: schedule,
            meta: {
                currentStatus,
                timeRemaining,
                currentTime: new Date()
            }
        });
    } catch (error) {
        console.error('[RESULT SCHEDULE] Error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Internal server error', 
            error: error.message 
        });
    }
});

// GET - Get all result access schedules (admin view)
app.get('/result-access-schedules', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ 
                success: false, 
                message: 'Access denied. Admin role required.' 
            });
        }

        const schedules = await ResultAccessSchedule.find()
            .populate('termId', 'name status')
            .populate('sessionId', 'name')
            .sort({ createdAt: -1 });

        // Add current status to each schedule
        const now = new Date();
        const schedulesWithStatus = schedules.map(schedule => {
            const startTime = new Date(schedule.resultStartTime);
            const deadline = new Date(schedule.resultDeadline);

            let currentStatus = 'inactive';
            if (schedule.isActive) {
                if (now < startTime) {
                    currentStatus = 'before_start';
                } else if (now > deadline) {
                    currentStatus = 'deadline_passed';
                } else {
                    currentStatus = 'active';
                }
            }

            return {
                ...schedule.toObject(),
                currentStatus
            };
        });

        res.json({
            success: true,
            data: schedulesWithStatus
        });
    } catch (error) {
        console.error('[RESULT SCHEDULES] Error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Internal server error', 
            error: error.message 
        });
    }
});

// POST - Create result access schedule
app.post('/result-access-schedule', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ 
                success: false, 
                message: 'Access denied. Admin role required.' 
            });
        }

        const { termId, sessionId, resultStartTime, resultDeadline, message, isActive } = req.body;

        // Validate required fields
        if (!termId || !sessionId || !resultStartTime || !resultDeadline) {
            return res.status(400).json({ 
                success: false, 
                message: 'Term, Session, Start Time, and Deadline are required.' 
            });
        }

        // Validate dates
        const startTime = new Date(resultStartTime);
        const deadline = new Date(resultDeadline);

        if (isNaN(startTime.getTime()) || isNaN(deadline.getTime())) {
            return res.status(400).json({ 
                success: false, 
                message: 'Invalid date format for start time or deadline.' 
            });
        }

        if (deadline <= startTime) {
            return res.status(400).json({ 
                success: false, 
                message: 'Deadline must be after start time.' 
            });
        }

        // Validate term and session exist
        const [termExists, sessionExists] = await Promise.all([
            Term.findById(termId),
            Session.findById(sessionId)
        ]);

        if (!termExists) {
            return res.status(404).json({ 
                success: false, 
                message: 'Term not found.' 
            });
        }

        if (!sessionExists) {
            return res.status(404).json({ 
                success: false, 
                message: 'Session not found.' 
            });
        }

        // Check for existing schedule for this term
        const existingSchedule = await ResultAccessSchedule.findOne({ termId });
        if (existingSchedule) {
            return res.status(400).json({ 
                success: false, 
                message: 'A schedule already exists for this term. Please update it instead.',
                existingScheduleId: existingSchedule._id
            });
        }

        const schedule = new ResultAccessSchedule({
            termId,
            sessionId,
            resultStartTime: startTime,
            resultDeadline: deadline,
            message: message || 'Results are not available at this time. Please check back later.',
            isActive: isActive !== undefined ? isActive : true
        });

        await schedule.save();
        await schedule.populate(['termId', 'sessionId']);

        console.log(`[RESULT SCHEDULE] Created schedule for term ${termExists.name}: ${startTime} to ${deadline}`);

        res.status(201).json({
            success: true,
            message: 'Result access schedule created successfully',
            data: schedule
        });
    } catch (error) {
        console.error('[RESULT SCHEDULE] Error creating:', error);
        if (error.code === 11000) {
            return res.status(400).json({ 
                success: false, 
                message: 'A schedule already exists for this term.' 
            });
        }
        res.status(500).json({ 
            success: false, 
            message: 'Internal server error', 
            error: error.message 
        });
    }
});

// PUT - Update result access schedule
app.put('/result-access-schedule/:id', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ 
                success: false, 
                message: 'Access denied. Admin role required.' 
            });
        }

        const { resultStartTime, resultDeadline, message, isActive, termId, sessionId } = req.body;

        const schedule = await ResultAccessSchedule.findById(req.params.id);
        if (!schedule) {
            return res.status(404).json({ 
                success: false, 
                message: 'Schedule not found.' 
            });
        }

        // Validate dates if provided
        if (resultStartTime || resultDeadline) {
            const startTime = resultStartTime ? new Date(resultStartTime) : schedule.resultStartTime;
            const deadline = resultDeadline ? new Date(resultDeadline) : schedule.resultDeadline;

            if (isNaN(startTime.getTime()) || isNaN(deadline.getTime())) {
                return res.status(400).json({ 
                    success: false, 
                    message: 'Invalid date format.' 
                });
            }

            if (deadline <= startTime) {
                return res.status(400).json({ 
                    success: false, 
                    message: 'Deadline must be after start time.' 
                });
            }
        }

        // Update fields
        if (resultStartTime) schedule.resultStartTime = new Date(resultStartTime);
        if (resultDeadline) schedule.resultDeadline = new Date(resultDeadline);
        if (message !== undefined) schedule.message = message;
        if (isActive !== undefined) schedule.isActive = isActive;
        if (termId) schedule.termId = termId;
        if (sessionId) schedule.sessionId = sessionId;

        await schedule.save();
        await schedule.populate(['termId', 'sessionId']);

        console.log(`[RESULT SCHEDULE] Updated schedule ${schedule._id}`);

        res.json({
            success: true,
            message: 'Result access schedule updated successfully',
            data: schedule
        });
    } catch (error) {
        console.error('[RESULT SCHEDULE] Error updating:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Internal server error', 
            error: error.message 
        });
    }
});

// PATCH - Toggle schedule active status
app.patch('/result-access-schedule/:id/toggle-active', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ 
                success: false, 
                message: 'Access denied. Admin role required.' 
            });
        }

        const schedule = await ResultAccessSchedule.findById(req.params.id);
        if (!schedule) {
            return res.status(404).json({ 
                success: false, 
                message: 'Schedule not found.' 
            });
        }

        schedule.isActive = !schedule.isActive;
        await schedule.save();
        await schedule.populate(['termId', 'sessionId']);

        console.log(`[RESULT SCHEDULE] Schedule ${schedule._id} ${schedule.isActive ? 'activated' : 'deactivated'}`);

        res.json({
            success: true,
            message: `Schedule ${schedule.isActive ? 'activated' : 'deactivated'}`,
            data: schedule
        });
    } catch (error) {
        console.error('[RESULT SCHEDULE] Error toggling:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Internal server error', 
            error: error.message 
        });
    }
});

// DELETE - Delete result access schedule
app.delete('/result-access-schedule/:id', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ 
                success: false, 
                message: 'Access denied. Admin role required.' 
            });
        }

        const schedule = await ResultAccessSchedule.findByIdAndDelete(req.params.id);
        if (!schedule) {
            return res.status(404).json({ 
                success: false, 
                message: 'Schedule not found.' 
            });
        }

        console.log(`[RESULT SCHEDULE] Deleted schedule ${req.params.id}`);

        res.json({
            success: true,
            message: 'Result access schedule deleted successfully'
        });
    } catch (error) {
        console.error('[RESULT SCHEDULE] Error deleting:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Internal server error', 
            error: error.message 
        });
    }
});

// Public result access status (for result check page)
app.get('/public/result-access-status', async (req, res) => {
    try {
        const resultStatus = {
            scheduleActive: false,
            scheduleStatus: null,
            scheduleDetails: null,
            message: null
        };

        const activeTerm = await Term.findOne({ status: 'active', isActive: true });
        
        if (activeTerm) {
            const schedule = await ResultAccessSchedule.findOne({
                termId: activeTerm._id,
                isActive: true
            });

            if (schedule) {
                resultStatus.scheduleActive = true;
                const now = new Date();
                const startTime = new Date(schedule.resultStartTime);
                const deadline = new Date(schedule.resultDeadline);

                let scheduleStatus = 'active';
                let timeRemaining = null;

                if (now < startTime) {
                    scheduleStatus = 'before_start';
                    const diff = startTime - now;
                    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
                    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
                    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
                    timeRemaining = { days, hours, minutes };
                    
                    let timeDisplay = '';
                    if (days > 0) {
                        timeDisplay = `Results will be available in ${days} day(s) and ${hours} hour(s)`;
                    } else if (hours > 0) {
                        timeDisplay = `Results will be available in ${hours} hour(s) and ${minutes} minute(s)`;
                    } else {
                        timeDisplay = `Results will be available in ${minutes} minute(s)`;
                    }
                    resultStatus.message = schedule.message || timeDisplay;
                } else if (now > deadline) {
                    scheduleStatus = 'deadline_passed';
                    resultStatus.message = 'The result viewing period has ended.';
                } else {
                    const diff = deadline - now;
                    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
                    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
                    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
                    timeRemaining = { days, hours, minutes };
                    resultStatus.message = 'Results are currently available.';
                }

                resultStatus.scheduleStatus = scheduleStatus;
                resultStatus.scheduleDetails = {
                    resultStartTime: schedule.resultStartTime,
                    resultDeadline: schedule.resultDeadline,
                    timeRemaining
                };
            } else {
                resultStatus.message = 'No result schedule has been set.';
            }
        } else {
            resultStatus.message = 'No active term found.';
        }

        res.json({
            success: true,
            data: resultStatus
        });
    } catch (error) {
        console.error('[PUBLIC RESULT STATUS] Error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Internal server error' 
        });
    }
});

// ===================================================================
// *** TEACHER BROADSHEET ROUTE ***
// ===================================================================

// GET - Get broadsheet for a class (teacher's assigned class)
// Endpoint: GET /teacher/broadsheet/:classId
// Query params: termId, sessionId, subjectFilter (all/assigned)
// ===================================================================
app.get('/class-teacher/broadsheet', authenticateToken, async (req, res) => {
    try {
        // ========== 1. AUTHORIZATION ==========
        if (req.user.role !== 'teacher') {
            return res.status(403).json({
                success: false,
                message: 'Access denied. Teacher role required.'
            });
        }

        const { termId, sessionId } = req.query;

        // ========== 2. RESOLVE TERM/SESSION ==========
        const resolved = await resolveTermAndSession(termId, sessionId);

        if (!resolved.termId || !resolved.sessionId) {
            return res.status(400).json({
                success: false,
                message: 'No valid term or session found.'
            });
        }

        // ========== 3. GET CLASSES WHERE TEACHER IS CLASS TEACHER ==========
        const classes = await Class.find({
            teacherId: req.user.id,
            isDeleted: { $ne: true }
        })
            .populate('subjects', 'name code')
            .sort({ level: 1, section: 1, name: 1 });

        // ========== 4. HANDLE NO CLASSES ==========
        if (classes.length === 0) {
            return res.json({
                success: true,
                data: [],
                message: 'You are not assigned as a class teacher to any class. Contact admin for assignment.'
            });
        }

        // ========== 5. BUILD CLASS LIST WITH STATS ==========
        const classList = await Promise.all(classes.map(async (cls) => {
            // Count students
            const studentCount = await Student.countDocuments({
                classId: cls._id,
                isDeleted: { $ne: true }
            });

            // Count approved assessments (try multiple field patterns)
            let assessmentCount = 0;
            
            // Try camelCase first
            assessmentCount = await ContinuousAssessment.countDocuments({
                classId: cls._id,
                termId: resolved.termId,
                sessionId: resolved.sessionId,
                status: 'approved',
                isActive: true
            });

            // Fallback to snake_case if 0
            if (assessmentCount === 0) {
                assessmentCount = await ContinuousAssessment.countDocuments({
                    class_id: cls._id,
                    term_id: resolved.termId,
                    session_id: resolved.sessionId,
                    status: 'approved',
                    is_active: true
                });
            }

            // Fallback without isActive
            if (assessmentCount === 0) {
                assessmentCount = await ContinuousAssessment.countDocuments({
                    classId: cls._id,
                    termId: resolved.termId,
                    sessionId: resolved.sessionId,
                    status: 'approved'
                });
            }

            // Count class teacher comments
            let commentCount = 0;
            try {
                commentCount = await ClassTeacherComment.countDocuments({
                    class_id: cls._id,
                    term: resolved.termName,
                    session: resolved.sessionName,
                    isActive: true
                });
            } catch (err) {
                // Silent fail if collection doesn't exist
            }

            return {
                classId: cls._id,
                className: cls.name,
                classLevel: cls.level,
                classSection: cls.section,
                classSession: cls.session,
                studentCount,
                subjectCount: (cls.subjects || []).length,
                assessmentCount,
                commentCount,
                hasBroadsheetData: assessmentCount > 0,
                hasComments: commentCount > 0,
                completionPercentage: studentCount > 0
                    ? Math.round((commentCount / studentCount) * 100)
                    : 0
            };
        }));

        // ========== 6. RESPOND ==========
        console.log(`[CLASS TEACHER CLASSES] Found ${classList.length} classes for teacher ${req.user.id}`);

        res.json({
            success: true,
            data: classList,
            meta: {
                termId: resolved.termId,
                termName: resolved.termName,
                sessionId: resolved.sessionId,
                sessionName: resolved.sessionName,
                totalClasses: classList.length
            }
        });

    } catch (error) {
        console.error('[CLASS TEACHER CLASSES] Error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

app.get('/teacher/broadsheet/:classId', authenticateToken, async (req, res) => {
    try {
        // ========== 1. AUTHORIZATION CHECK ==========
        if (req.user.role !== 'teacher') {
            return res.status(403).json({ 
                success: false, 
                message: 'Access denied. Teacher role required.' 
            });
        }

        const { classId } = req.params;
        const { termId, sessionId, subjectFilter } = req.query;

        // Validate classId
        if (!mongoose.Types.ObjectId.isValid(classId)) {
            return res.status(400).json({ 
                success: false, 
                message: 'Invalid class ID format.' 
            });
        }

        // ========== 2. VERIFY TEACHER ACCESS ==========
        const classData = await Class.findById(classId)
            .populate('teacherId', 'firstName lastName')
            .populate('subjects', 'name code');

        if (!classData) {
            return res.status(404).json({ 
                success: false, 
                message: 'Class not found.' 
            });
        }

        // Check if teacher is the class teacher OR has subject assignments
        const isClassTeacher = classData.teacherId && 
            classData.teacherId._id.toString() === req.user.id;

        const teacherAssignments = await TeacherAssignment.find({
            teacher_id: req.user.id,
            class_id: classId,
            isActive: true
        }).populate('subject_id', 'name code');

        if (!isClassTeacher && teacherAssignments.length === 0) {
            return res.status(403).json({ 
                success: false, 
                message: 'Access denied. You are not the class teacher or assigned to any subject in this class.' 
            });
        }

        // ========== 3. GET TERM AND SESSION ==========
        let term, session;

        if (termId) {
            term = await Term.findById(termId);
        }
        if (!term) {
            term = await Term.findOne({ status: 'active', isActive: true });
        }
        if (!term) {
            term = await Term.findOne({ isActive: true }).sort({ startDate: -1 });
        }

        if (sessionId) {
            session = await Session.findById(sessionId);
        }
        if (!session && term) {
            session = term.session ? await Session.findById(term.session) : null;
        }
        if (!session) {
            session = await Session.findOne({ isActive: true }).sort({ name: -1 });
        }

        if (!term || !session) {
            return res.status(400).json({ 
                success: false, 
                message: 'No valid term or session found.' 
            });
        }

        // ========== 4. DETERMINE SUBJECTS TO SHOW ==========
        let subjectsToShow = [];

        if (subjectFilter === 'assigned') {
            // Show only subjects assigned to this teacher
            subjectsToShow = teacherAssignments
                .filter(a => a.subject_id)
                .map(a => ({
                    subjectId: a.subject_id._id,
                    subjectName: a.subject_id.name,
                    subjectCode: a.subject_id.code
                }));
        } else {
            // Show all subjects in the class (default)
            subjectsToShow = (classData.subjects || [])
                .filter(s => s != null)
                .map(s => ({
                    subjectId: s._id,
                    subjectName: s.name,
                    subjectCode: s.code
                }));
        }

        if (subjectsToShow.length === 0) {
            return res.status(404).json({ 
                success: false, 
                message: 'No subjects found for this class.' 
            });
        }

        // Sort subjects alphabetically
        subjectsToShow.sort((a, b) => a.subjectName.localeCompare(b.subjectName));

        const subjectIds = subjectsToShow.map(s => s.subjectId);

        // ========== 5. GET STUDENTS IN CLASS ==========
        const students = await Student.find({ 
            classId: classId, 
            isDeleted: { $ne: true } 
        })
            .select('firstName lastName admissionNumber gender')
            .sort({ lastName: 1, firstName: 1 });

        if (students.length === 0) {
            return res.json({
                success: true,
                data: {
                    classInfo: {
                        classId: classData._id,
                        className: classData.name,
                        classLevel: classData.level,
                        classSection: classData.section,
                        classTeacher: classData.teacherId 
                            ? `${classData.teacherId.firstName} ${classData.teacherId.lastName}` 
                            : 'Not Assigned'
                    },
                    termInfo: {
                        id: term._id,
                        name: term.name
                    },
                    sessionInfo: {
                        id: session._id,
                        name: session.name
                    },
                    subjects: subjectsToShow,
                    students: [],
                    statistics: {
                        totalStudents: 0,
                        highestTotal: 0,
                        lowestTotal: 0,
                        classAverage: 0,
                        subjectsPassed: 0
                    }
                },
                message: 'No students found in this class.'
            });
        }

        const studentIds = students.map(s => s._id);

        // ========== 6. GET ALL APPROVED ASSESSMENTS ==========
        const assessments = await ContinuousAssessment.find({
            studentId: { $in: studentIds },
            classId: classId,
            subjectId: { $in: subjectIds },
            termId: term._id,
            sessionId: session._id,
            status: 'approved',
            isActive: true
        });

        // Build assessment map: "studentId::subjectId" -> assessment
        const assessmentMap = {};
        assessments.forEach(a => {
            const key = `${a.studentId}::${a.subjectId}`;
            assessmentMap[key] = a;
        });

        // ========== 7. BUILD BROADSHEET DATA ==========
        const broadsheetStudents = [];
        let allTotals = [];

        students.forEach(student => {
            const scores = {};
            let studentTotal = 0;
            let subjectsWithScores = 0;

            subjectsToShow.forEach(subject => {
                const key = `${student._id}::${subject.subjectId}`;
                const assessment = assessmentMap[key];

                if (assessment) {
                    scores[subject.subjectId.toString()] = {
                        testScore: assessment.testScore || 0,
                        noteTakingScore: assessment.noteTakingScore || 0,
                        assignmentScore: assessment.assignmentScore || 0,
                        totalCA: assessment.totalCA || 0,
                        examScore: assessment.examScore || 0,
                        totalScore: assessment.totalScore || 0,
                        grade: assessment.grade || '',
                        remark: assessment.remark || ''
                    };
                    studentTotal += assessment.totalScore || 0;
                    subjectsWithScores++;
                } else {
                    scores[subject.subjectId.toString()] = null;
                }
            });

            const averageScore = subjectsWithScores > 0 
                ? Math.round((studentTotal / subjectsWithScores) * 100) / 100 
                : 0;

            broadsheetStudents.push({
                studentId: student._id,
                studentName: `${student.lastName} ${student.firstName}`,
                firstName: student.firstName,
                lastName: student.lastName,
                admissionNumber: student.admissionNumber,
                gender: student.gender,
                scores: scores,
                totalScore: studentTotal,
                averageScore: averageScore,
                subjectsWithScores: subjectsWithScores,
                totalSubjects: subjectsToShow.length
            });

            if (subjectsWithScores > 0) {
                allTotals.push(studentTotal);
            }
        });

        // ========== 8. CALCULATE POSITIONS ==========
        // Sort by total score descending for position calculation
        const sortedByTotal = [...broadsheetStudents]
            .sort((a, b) => b.totalScore - a.totalScore);

        sortedByTotal.forEach((student, index) => {
            // Handle ties - students with same score get same position
            if (index > 0 && student.totalScore === sortedByTotal[index - 1].totalScore) {
                student.position = sortedByTotal[index - 1].position;
            } else {
                student.position = index + 1;
            }
        });

        // Map positions back to original order
        const positionMap = {};
        sortedByTotal.forEach(student => {
            positionMap[student.studentId.toString()] = student.position;
        });

        broadsheetStudents.forEach(student => {
            student.position = positionMap[student.studentId.toString()] || 0;
        });

        // ========== 9. CALCULATE STATISTICS ==========
        const studentsWithScores = broadsheetStudents.filter(s => s.subjectsWithScores > 0);
        const highestTotal = allTotals.length > 0 ? Math.max(...allTotals) : 0;
        const lowestTotal = allTotals.length > 0 ? Math.min(...allTotals) : 0;
        const classAverage = allTotals.length > 0 
            ? Math.round((allTotals.reduce((a, b) => a + b, 0) / allTotals.length) * 100) / 100 
            : 0;

        // Count subjects where at least one student has a score
        const subjectsPassed = subjectsToShow.filter(subject => {
            return assessments.some(a => a.subjectId.toString() === subject.subjectId.toString());
        }).length;

        // ========== 10. CALCULATE SUBJECT STATISTICS ==========
        const subjectStats = subjectsToShow.map(subject => {
            const subjectAssessments = assessments.filter(
                a => a.subjectId.toString() === subject.subjectId.toString()
            );

            if (subjectAssessments.length === 0) {
                return {
                    ...subject,
                    totalStudents: 0,
                    assessedStudents: 0,
                    averageScore: 0,
                    highestScore: 0,
                    lowestScore: 0,
                    passCount: 0,
                    failCount: 0,
                    gradeDistribution: { A: 0, B: 0, C: 0, D: 0, E: 0, F: 0 }
                };
            }

            const scores = subjectAssessments.map(a => a.totalScore);
            const passCount = subjectAssessments.filter(a => a.totalScore >= 50).length;
            const failCount = subjectAssessments.length - passCount;

            // Grade distribution
            const gradeDistribution = { A: 0, B: 0, C: 0, D: 0, E: 0, F: 0 };
            subjectAssessments.forEach(a => {
                const grade = a.grade?.toUpperCase();
                if (grade && gradeDistribution.hasOwnProperty(grade)) {
                    gradeDistribution[grade]++;
                }
            });

            return {
                ...subject,
                totalStudents: students.length,
                assessedStudents: subjectAssessments.length,
                averageScore: Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 100) / 100,
                highestScore: Math.max(...scores),
                lowestScore: Math.min(...scores),
                passCount,
                failCount,
                passRate: Math.round((passCount / subjectAssessments.length) * 100),
                gradeDistribution
            };
        });

        // ========== 11. BUILD RESPONSE ==========
        console.log(`[BROADSHEET] Teacher ${req.user.id} viewed broadsheet for class ${classData.name}. Students: ${students.length}, Subjects: ${subjectsToShow.length}`);

        res.json({
            success: true,
            data: {
                classInfo: {
                    classId: classData._id,
                    className: classData.name,
                    classLevel: classData.level,
                    classSection: classData.section,
                    classTeacher: classData.teacherId 
                        ? `${classData.teacherId.firstName} ${classData.teacherId.lastName}` 
                        : 'Not Assigned',
                    isClassTeacher: isClassTeacher,
                    assignedSubjects: teacherAssignments.length
                },
                termInfo: {
                    id: term._id,
                    name: term.name,
                    status: term.status
                },
                sessionInfo: {
                    id: session._id,
                    name: session.name
                },
                subjects: subjectsToShow,
                subjectStats: subjectStats,
                students: broadsheetStudents,
                statistics: {
                    totalStudents: students.length,
                    assessedStudents: studentsWithScores.length,
                    notAssessedStudents: students.length - studentsWithScores.length,
                    highestTotal,
                    lowestTotal,
                    classAverage,
                    subjectsTotal: subjectsToShow.length,
                    subjectsWithScores: subjectsPassed
                }
            }
        });

    } catch (error) {
        console.error('[TEACHER BROADSHEET] Error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Internal server error', 
            error: error.message 
        });
    }
});

// ===================================================================
// *** ADMIN CA FILTER OPTIONS ***
// ===================================================================
app.get('/admin/ca/filter-options', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied.' });
        }

        const { termId, sessionId, classId } = req.query;
        
        const matchStage = { isActive: true };
        
        if (termId && mongoose.Types.ObjectId.isValid(termId)) {
            matchStage.termId = new mongoose.Types.ObjectId(termId);
        }
        if (sessionId && mongoose.Types.ObjectId.isValid(sessionId)) {
            matchStage.sessionId = new mongoose.Types.ObjectId(sessionId);
        }
        if (classId && mongoose.Types.ObjectId.isValid(classId)) {
            matchStage.classId = new mongoose.Types.ObjectId(classId);
        }

        // Get DISTINCT subjects that have CA records
        const subjectsWithCA = await ContinuousAssessment.aggregate([
            { $match: matchStage },
            { $group: { _id: '$subjectId', count: { $sum: 1 } } },
            { $sort: { count: -1 } }
        ]);

        const subjectIds = subjectsWithCA.map(s => s._id);
        
        const populatedSubjects = await Subject.find({
            _id: { $in: subjectIds }
        }).select('name code classLevel');

        const subjectsWithOptions = populatedSubjects.map(sub => ({
            _id: sub._id,
            name: sub.name,
            code: sub.code,
            classLevel: sub.classLevel,
            submissionCount: subjectsWithCA.find(s => s._id.toString() === sub._id.toString())?.count || 0
        }));

        // Get DISTINCT classes that have CA records
        const classesWithCA = await ContinuousAssessment.aggregate([
            { $match: matchStage },
            { $group: { _id: '$classId', count: { $sum: 1 } } },
            { $sort: { count: -1 } }
        ]);

        const classIds = classesWithCA.map(c => c._id);
        
        const populatedClasses = await Class.find({
            _id: { $in: classIds }
        }).select('name level section');

        const classesWithOptions = populatedClasses.map(cls => ({
            _id: cls._id,
            name: cls.name,
            level: cls.level,
            section: cls.section,
            submissionCount: classesWithCA.find(c => c._id.toString() === cls._id.toString())?.count || 0
        }));

        // Get status counts
        const statusCounts = await ContinuousAssessment.aggregate([
            { $match: matchStage },
            { $group: { _id: '$status', count: { $sum: 1 } } }
        ]);

        const statusMap = { draft: 0, submitted: 0, approved: 0 };
        statusCounts.forEach(s => {
            if (s._id && statusMap.hasOwnProperty(s._id)) {
                statusMap[s._id] = s.count;
            }
        });

        res.json({
            success: true,
            data: {
                subjects: subjectsWithOptions,
                classes: classesWithOptions,
                statusCounts: statusMap
            }
        });

    } catch (error) {
        console.error('[ADMIN CA FILTER OPTIONS] Error:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// ===================================================================
// *** ADMIN CA ASSESSMENTS (with all filters) ***
// ===================================================================
app.get('/admin/ca/assessments', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied.' });
        }

        const { termId, sessionId, classId, subjectId, teacherId, status, search, page = 1, limit = 50 } = req.query;

        const query = { isActive: true };

        if (termId && mongoose.Types.ObjectId.isValid(termId)) query.termId = new mongoose.Types.ObjectId(termId);
        if (sessionId && mongoose.Types.ObjectId.isValid(sessionId)) query.sessionId = new mongoose.Types.ObjectId(sessionId);
        if (classId) query.classId = classId;
        if (subjectId) query.subjectId = subjectId;
        if (teacherId) query.teacherId = teacherId;
        if (status) query.status = status;

        // Handle student search
        if (search) {
            const students = await Student.find({
                $or: [
                    { firstName: { $regex: search, $options: 'i' } },
                    { lastName: { $regex: search, $options: 'i' } },
                    { admissionNumber: { $regex: search, $options: 'i' } }
                ]
            }).select('_id');
            
            if (students.length > 0) {
                query.studentId = { $in: students.map(s => s._id) };
            } else {
                return res.json({ success: true, data: [], pagination: { total: 0, pages: 0 } });
            }
        }

        const skip = (page - 1) * limit;

        const [assessments, total] = await Promise.all([
            ContinuousAssessment.find(query)
                .populate('studentId', 'firstName lastName admissionNumber')
                .populate('classId', 'name level section')
                .populate('subjectId', 'name code')
                .populate('termId', 'name')
                .populate('sessionId', 'name')
                .populate('teacherId', 'firstName lastName')
                .populate('approvedBy', 'name')
                .sort({ updatedAt: -1 })
                .skip(skip)
                .limit(parseInt(limit)),
            ContinuousAssessment.countDocuments(query)
        ]);

        res.json({
            success: true,
            data: assessments,
            pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / limit) }
        });

    } catch (error) {
        console.error('[ADMIN CA ASSESSMENTS] Error:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
});

// ===================================================================
// *** CLEAR APPROVAL STATUS BY CLASS AND SUBJECT ***
// ===================================================================

// PATCH - Clear approval status for CA records by class and subject
// Endpoint: PATCH /admin/ca/clear-approval-status
// Body: { classId, subjectId, termId?, sessionId?, resetTo? }
// ===================================================================
// ===================================================================
// *** MAIN ENDPOINT: CLEAR APPROVAL STATUS ***
// ===================================================================

// PATCH - Clear approval status for CA records by class and subject
// This resets approved CA back to draft so teachers can re-edit scores
app.patch('/admin/ca/clear-approval-status', authenticateToken, async (req, res) => {
    try {
        // ========== AUTHORIZATION ==========
        if (req.user.role !== 'admin') {
            return res.status(403).json({
                success: false,
                message: 'Access denied. Admin role required.'
            });
        }

        const { classId, subjectId, termId, sessionId, resetTo, studentIds } = req.body;

        // ========== VALIDATION ==========
        if (!classId || !subjectId) {
            return res.status(400).json({
                success: false,
                message: 'classId and subjectId are required.'
            });
        }

        if (!mongoose.Types.ObjectId.isValid(classId)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid classId format.'
            });
        }

        if (!mongoose.Types.ObjectId.isValid(subjectId)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid subjectId format.'
            });
        }

        const validStatuses = ['draft', 'submitted'];
        const targetStatus = resetTo || 'draft';

        if (!validStatuses.includes(targetStatus)) {
            return res.status(400).json({
                success: false,
                message: `Invalid resetTo value. Must be one of: ${validStatuses.join(', ')}`
            });
        }

        // ========== VERIFY CLASS AND SUBJECT EXIST ==========
        const [classExists, subjectExists] = await Promise.all([
            Class.findById(classId),
            Subject.findById(subjectId)
        ]);

        if (!classExists) {
            return res.status(404).json({
                success: false,
                message: 'Class not found.'
            });
        }

        if (!subjectExists) {
            return res.status(404).json({
                success: false,
                message: 'Subject not found.'
            });
        }

        // ========== BUILD QUERY ==========
        const query = {
            classId: new mongoose.Types.ObjectId(classId),
            subjectId: new mongoose.Types.ObjectId(subjectId),
            status: 'approved',
            isActive: true
        };

        if (termId && mongoose.Types.ObjectId.isValid(termId)) {
            query.termId = new mongoose.Types.ObjectId(termId);
        }

        if (sessionId && mongoose.Types.ObjectId.isValid(sessionId)) {
            query.sessionId = new mongoose.Types.ObjectId(sessionId);
        }

        // Optional: Filter by specific students only
        if (studentIds && Array.isArray(studentIds) && studentIds.length > 0) {
            const validStudentIds = studentIds.filter(id => mongoose.Types.ObjectId.isValid(id));
            if (validStudentIds.length > 0) {
                query.studentId = { $in: validStudentIds.map(id => new mongoose.Types.ObjectId(id)) };
            }
        }

        // ========== COUNT BEFORE UPDATE ==========
        const countBefore = await ContinuousAssessment.countDocuments(query);

        if (countBefore === 0) {
            return res.status(404).json({
                success: false,
                message: 'No approved CA records found for the selected filters.',
                data: {
                    classId,
                    subjectId,
                    termId: termId || null,
                    sessionId: sessionId || null,
                    recordsAffected: 0
                }
            });
        }

        // ========== PERFORM UPDATE ==========
        const updateResult = await ContinuousAssessment.updateMany(
            query,
            {
                $set: { status: targetStatus },
                $unset: { approvedBy: 1, approvedAt: 1 }
            }
        );

        // ========== VERIFY UPDATE ==========
        const countAfter = await ContinuousAssessment.countDocuments({
            classId: new mongoose.Types.ObjectId(classId),
            subjectId: new mongoose.Types.ObjectId(subjectId),
            status: targetStatus,
            isActive: true
        });

        // ========== LOG ACTION ==========
        const className = `${classExists.name} ${classExists.section || ''}`.trim();
        console.log(`[CLEAR CA APPROVAL] Admin ${req.user.id} cleared approval for:`);
        console.log(`  - Class: ${className}`);
        console.log(`  - Subject: ${subjectExists.name}`);
        console.log(`  - Term: ${termId || 'All terms'}`);
        console.log(`  - Session: ${sessionId || 'All sessions'}`);
        console.log(`  - Reset to: ${targetStatus}`);
        console.log(`  - Records affected: ${updateResult.modifiedCount}`);

        // ========== SEND RESPONSE ==========
        res.json({
            success: true,
            message: `Successfully cleared approval for ${updateResult.modifiedCount} CA record(s). Teachers can now re-edit these scores.`,
            data: {
                classInfo: {
                    id: classExists._id,
                    name: className,
                    level: classExists.level
                },
                subjectInfo: {
                    id: subjectExists._id,
                    name: subjectExists.name,
                    code: subjectExists.code
                },
                filters: {
                    classId,
                    subjectId,
                    termId: termId || null,
                    sessionId: sessionId || null,
                    studentIds: studentIds || null
                },
                result: {
                    recordsFound: countBefore,
                    recordsAffected: updateResult.modifiedCount,
                    resetTo: targetStatus,
                    nowInStatus: countAfter  // ✅ ADDED - matches frontend expectation
                }
            }
        });

    } catch (error) {
        console.error('[CLEAR CA APPROVAL] Error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});
// GET - Get classes with approved CA for dropdown selection
// Endpoint: GET /admin/ca/classes-with-approved
// Query: termId, sessionId
// ===================================================================
app.get('/admin/ca/classes-with-approved', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({
                success: false,
                message: 'Access denied. Admin role required.'
            });
        }

        const { termId, sessionId } = req.query;

        // Build match query
        const matchQuery = {
            status: 'approved',
            isActive: true
        };

        if (termId && mongoose.Types.ObjectId.isValid(termId)) {
            matchQuery.termId = new mongoose.Types.ObjectId(termId);
        }
        if (sessionId && mongoose.Types.ObjectId.isValid(sessionId)) {
            matchQuery.sessionId = new mongoose.Types.ObjectId(sessionId);
        }

        // Aggregate to get unique classes with approved CA
        const classesWithApproved = await ContinuousAssessment.aggregate([
            { $match: matchQuery },
            {
                $group: {
                    _id: '$classId',
                    totalApproved: { $sum: 1 },
                    uniqueSubjects: { $addToSet: '$subjectId' }
                }
            },
            { $sort: { totalApproved: -1 } }
        ]);

        if (classesWithApproved.length === 0) {
            return res.json({
                success: true,
                data: [],
                message: 'No classes with approved CA records found.'
            });
        }

        // Populate class details
        const classIds = classesWithApproved.map(c => c._id);
        const classes = await Class.find({ _id: { $in: classIds }, isActive: true })
            .select('name level section session')
            .sort({ name: 1, section: 1 });

        // Build response
        const responseData = classes.map(cls => {
            const matchedClass = classesWithApproved.find(c => c._id.toString() === cls._id.toString());
            return {
                classId: cls._id,
                className: `${cls.name} ${cls.section || ''}`.trim(),
                classLevel: cls.level,
                classSession: cls.session,
                approvedRecords: matchedClass ? matchedClass.totalApproved : 0,
                uniqueSubjects: matchedClass ? matchedClass.uniqueSubjects.length : 0
            };
        });

        res.json({
            success: true,
            data: responseData,
            meta: {
                totalClasses: responseData.length,
                filters: {
                    termId: termId || null,
                    sessionId: sessionId || null
                }
            }
        });

    } catch (error) {
        console.error('[CLASSES WITH APPROVED] Error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});


// Endpoint: GET /admin/ca/classes/:classId/subjects-with-approved
// ===================================================================
// Query: termId, sessionId
app.get('/admin/ca/classes/:classId/subjects-with-approved', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({
                success: false,
                message: 'Access denied. Admin role required.'
            });
        }

        const { classId } = req.params;
        const { termId, sessionId } = req.query;

        // Validate classId
        if (!mongoose.Types.ObjectId.isValid(classId)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid classId format.'
            });
        }

        // Verify class exists
        const classExists = await Class.findById(classId);
        if (!classExists) {
            return res.status(404).json({
                success: false,
                message: 'Class not found.'
            });
        }

        // Build match query
        const matchQuery = {
            classId: new mongoose.Types.ObjectId(classId),
            status: 'approved',
            isActive: true
        };

        if (termId && mongoose.Types.ObjectId.isValid(termId)) {
            matchQuery.termId = new mongoose.Types.ObjectId(termId);
        }
        if (sessionId && mongoose.Types.ObjectId.isValid(sessionId)) {
            matchQuery.sessionId = new mongoose.Types.ObjectId(sessionId);
        }

        // Aggregate to get unique subjects with approved CA
        const subjectsWithApproved = await ContinuousAssessment.aggregate([
            { $match: matchQuery },
            {
                $group: {
                    _id: '$subjectId',
                    totalApproved: { $sum: 1 },
                    uniqueStudents: { $addToSet: '$studentId' },
                    teachers: { $addToSet: '$teacherId' }
                }
            },
            { $sort: { totalApproved: -1 } }
        ]);

        if (subjectsWithApproved.length === 0) {
            return res.json({
                success: true,
                data: [],
                meta: {
                    className: `${classExists.name} ${classExists.section || ''}`.trim(),
                    classId: classExists._id,
                    totalSubjects: 0,  // ✅ ADDED
                    filters: {         // ✅ ADDED
                        termId: termId || null,
                        sessionId: sessionId || null
                    }
                },
                message: `No subjects with approved CA records found for ${classExists.name} ${classExists.section || ''}.`
            });
        }

        // Populate subject details
        const subjectIds = subjectsWithApproved.map(s => s._id);
        const subjects = await Subject.find({ _id: { $in: subjectIds } })
            .select('name code classLevel')
            .sort({ name: 1 });

        // Populate teacher names for context
        const teacherIds = [...new Set(subjectsWithApproved.flatMap(s => s.teachers || []))];
        const teachers = await Teacher.find({ _id: { $in: teacherIds } })
            .select('firstName lastName');
        const teacherMap = {};
        teachers.forEach(t => {
            teacherMap[t._id.toString()] = `${t.firstName} ${t.lastName}`;
        });

        // Build response
        const responseData = subjects.map(sub => {
            const matchedSubject = subjectsWithApproved.find(s => s._id.toString() === sub._id.toString());
            const teacherList = (matchedSubject?.teachers || [])
                .map(tId => teacherMap[tId.toString()] || 'Unknown')
                .filter((name, index, self) => self.indexOf(name) === index);

            return {
                subjectId: sub._id,
                subjectName: sub.name,
                subjectCode: sub.code,
                classLevel: sub.classLevel,
                approvedRecords: matchedSubject ? matchedSubject.totalApproved : 0,
                uniqueStudents: matchedSubject ? matchedSubject.uniqueStudents.length : 0,
                teachers: teacherList
            };
        });

        res.json({
            success: true,
            data: responseData,
            meta: {
                className: `${classExists.name} ${classExists.section || ''}`.trim(),
                classId: classExists._id,
                totalSubjects: responseData.length,  // ✅ ADDED
                filters: {                             // ✅ ADDED
                    termId: termId || null,
                    sessionId: sessionId || null
                }
            }
        });

    } catch (error) {
        console.error('[SUBJECTS WITH APPROVED] Error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

// ===================================================================
// *** ADMIN CA APPROVAL MANAGEMENT ROUTES ***
// ===================================================================

// GET - Get classes with approved CA for dropdown selection

// GET - Get subjects with approved CA for a specific class

// ===================================================================
// *** MAIN ENDPOINT: CLEAR APPROVAL STATUS ***
// ===================================================================

// PATCH - Clear approval status for CA records by class and subject


// PATCH - Clear approval by specific assessment IDs (bulk)
app.patch('/admin/ca/clear-approval-status/by-ids', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({
                success: false,
                message: 'Access denied. Admin role required.'
            });
        }

        const { assessmentIds, resetTo } = req.body;

        if (!assessmentIds || !Array.isArray(assessmentIds) || assessmentIds.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'assessmentIds array is required.'
            });
        }

        const validStatuses = ['draft', 'submitted'];
        const targetStatus = resetTo || 'draft';

        if (!validStatuses.includes(targetStatus)) {
            return res.status(400).json({
                success: false,
                message: `Invalid resetTo value. Must be one of: ${validStatuses.join(', ')}`
            });
        }

        const validIds = assessmentIds.filter(id => mongoose.Types.ObjectId.isValid(id));

        if (validIds.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'No valid assessment IDs provided.'
            });
        }

        const updateResult = await ContinuousAssessment.updateMany(
            {
                _id: { $in: validIds },
                status: 'approved',
                isActive: true
            },
            {
                $set: { status: targetStatus },
                $unset: { approvedBy: 1, approvedAt: 1 }
            }
        );

        console.log(`[CLEAR CA BY IDS] Admin cleared ${updateResult.modifiedCount} assessments`);

        res.json({
            success: true,
            message: `Successfully cleared approval for ${updateResult.modifiedCount} record(s).`,
            data: {
                requested: assessmentIds.length,
                validIds: validIds.length,
                recordsAffected: updateResult.modifiedCount,
                resetTo: targetStatus
            }
        });

    } catch (error) {
        console.error('[CLEAR CA BY IDS] Error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

// GET - Preview what will be cleared (dry run)
app.get('/admin/ca/clear-approval-status/preview', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({
                success: false,
                message: 'Access denied. Admin role required.'
            });
        }

        const { classId, subjectId, termId, sessionId } = req.query;

        if (!classId || !subjectId) {
            return res.status(400).json({
                success: false,
                message: 'classId and subjectId are required.'
            });
        }

        if (!mongoose.Types.ObjectId.isValid(classId) || !mongoose.Types.ObjectId.isValid(subjectId)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid classId or subjectId format.'
            });
        }

        const query = {
            classId: new mongoose.Types.ObjectId(classId),
            subjectId: new mongoose.Types.ObjectId(subjectId),
            status: 'approved',
            isActive: true
        };

        if (termId && mongoose.Types.ObjectId.isValid(termId)) {
            query.termId = new mongoose.Types.ObjectId(termId);
        }
        if (sessionId && mongoose.Types.ObjectId.isValid(sessionId)) {
            query.sessionId = new mongoose.Types.ObjectId(sessionId);
        }

        const [records, classInfo, subjectInfo] = await Promise.all([
            ContinuousAssessment.find(query)
                .populate('studentId', 'firstName lastName admissionNumber')
                .populate('termId', 'name')
                .populate('sessionId', 'name')
                .populate('teacherId', 'firstName lastName')
                .select('studentId totalScore grade termId sessionId teacherId')
                .sort({ 'studentId.lastName': 1, 'studentId.firstName': 1 }),
            Class.findById(classId).select('name level section'),
            Subject.findById(subjectId).select('name code')
        ]);

        // Group by term/session for summary
        const byTermSession = {};
        records.forEach(r => {
            const key = `${r.termId?._id || 'unknown'}::${r.sessionId?._id || 'unknown'}`;
            if (!byTermSession[key]) {
                byTermSession[key] = {
                    termName: r.termId?.name || 'Unknown',
                    sessionName: r.sessionId?.name || 'Unknown',
                    termId: r.termId?._id,
                    sessionId: r.sessionId?._id,
                    count: 0,
                    students: []
                };
            }
            byTermSession[key].count++;
            byTermSession[key].students.push({
                studentId: r.studentId?._id,
                name: r.studentId ? `${r.studentId.lastName} ${r.studentId.firstName}` : 'Unknown',
                admissionNumber: r.studentId?.admissionNumber,
                totalScore: r.totalScore,
                grade: r.grade,
                teacherName: r.teacherId ? `${r.teacherId.firstName} ${r.teacherId.lastName}` : 'Unknown'
            });
        });

        res.json({
            success: true,
            data: {
                classInfo: classInfo ? {
                    id: classInfo._id,
                    name: `${classInfo.name} ${classInfo.section || ''}`.trim(),
                    level: classInfo.level
                } : null,
                subjectInfo: subjectInfo ? {
                    id: subjectInfo._id,
                    name: subjectInfo.name,
                    code: subjectInfo.code
                } : null,
                totalRecords: records.length,
                breakdown: Object.values(byTermSession),
                students: records.map(r => ({
                    studentId: r.studentId?._id,
                    name: r.studentId ? `${r.studentId.lastName} ${r.studentId.firstName}` : 'Unknown',
                    admissionNumber: r.studentId?.admissionNumber,
                    totalScore: r.totalScore,
                    grade: r.grade
                }))
            }
        });

    } catch (error) {
        console.error('[CLEAR CA PREVIEW] Error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});


// ===================================================================
// *** ADMIN STUDENT SCORES MANAGEMENT ***
// Admin-only routes to view/edit any student's CA scores
// (Bypasses teacher assignment checks)
// ===================================================================

// Middleware to verify admin role for these routes
const requireAdmin = (req, res, next) => {
    if (req.user.role !== 'admin') {
        return res.status(403).json({
            success: false,
            message: 'Access denied. Admin role required.'
        });
    }
    next();
};

// ─────────────────────────────────────────────────────────────
// GET - Admin view of a student's complete academic profile
// Shows: student info, class, subjects, and all CA scores
// Endpoint: GET /admin/students/:studentId/academic-profile
// Query: termId, sessionId
// ─────────────────────────────────────────────────────────────
app.get('/admin/students/:studentId/academic-profile', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const { studentId } = req.params;
        const { termId, sessionId } = req.query;

        // Validate studentId
        if (!mongoose.Types.ObjectId.isValid(studentId)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid student ID format.'
            });
        }

        // Get student with class info
        const student = await Student.findOne({
            _id: studentId,
            isDeleted: { $ne: true }
        }).populate('classId', 'name level section session subjects teacherId');

        if (!student) {
            return res.status(404).json({
                success: false,
                message: 'Student not found or has been deleted.'
            });
        }

        // Resolve term and session
        const resolved = await resolveTermAndSession(termId, sessionId);

        if (!resolved.termId || !resolved.sessionId) {
            return res.status(400).json({
                success: false,
                message: 'No valid term or session found. Please create a term and session first.'
            });
        }

        // Get subjects from the student's class
        const classSubjects = student.classId?.subjects || [];
        const populatedSubjects = await Subject.find({
            _id: { $in: classSubjects }
        }).select('name code classLevel').sort({ name: 1 });

        // Get all CA records for this student in this term/session
        const assessments = await ContinuousAssessment.find({
            studentId: student._id,
            termId: resolved.termId,
            sessionId: resolved.sessionId,
            isActive: true
        })
            .populate('subjectId', 'name code')
            .populate('classId', 'name level section')
            .populate('teacherId', 'firstName lastName')
            .populate('approvedBy', 'name')
            .sort({ 'subjectId.name': 1 });

        // Build subjects map with scores
        const subjectsWithScores = populatedSubjects.map(subject => {
            const assessment = assessments.find(
                a => a.subjectId && a.subjectId._id.toString() === subject._id.toString()
            );

            return {
                subjectId: subject._id,
                subjectName: subject.name,
                subjectCode: subject.code,
                classLevel: subject.classLevel,
                hasScore: !!assessment,
                assessment: assessment ? {
                    id: assessment._id,
                    classId: assessment.classId?._id,
                    className: assessment.classId ? `${assessment.classId.name} ${assessment.classId.section || ''}`.trim() : 'N/A',
                    teacherId: assessment.teacherId?._id,
                    teacherName: assessment.teacherId ? `${assessment.teacherId.firstName} ${assessment.teacherId.lastName}` : 'N/A',
                    testScore: assessment.testScore || 0,
                    noteTakingScore: assessment.noteTakingScore || 0,
                    assignmentScore: assessment.assignmentScore || 0,
                    totalCA: assessment.totalCA || 0,
                    examScore: assessment.examScore || 0,
                    totalScore: assessment.totalScore || 0,
                    grade: assessment.grade || '',
                    remark: assessment.remark || '',
                    status: assessment.status || 'draft',
                    approvedBy: assessment.approvedBy?.name || null,
                    approvedAt: assessment.approvedAt || null,
                    updatedAt: assessment.updatedAt
                } : null
            };
        });

        // Also get any assessments from OTHER classes (if student was transferred)
        const otherClassAssessments = assessments.filter(
            a => !a.classId || !student.classId || a.classId._id.toString() !== student.classId._id.toString()
        );

        // Calculate summary statistics
        const scoredAssessments = assessments.filter(a => a.totalScore > 0);
        const totalScore = scoredAssessments.reduce((sum, a) => sum + a.totalScore, 0);
        const averageScore = scoredAssessments.length > 0
            ? Math.round((totalScore / scoredAssessments.length) * 100) / 100
            : 0;

        // Grade distribution
        const gradeDistribution = {};
        scoredAssessments.forEach(a => {
            const g = a.grade || 'N/A';
            gradeDistribution[g] = (gradeDistribution[g] || 0) + 1;
        });

        res.json({
            success: true,
            data: {
                student: {
                    _id: student._id,
                    firstName: student.firstName,
                    lastName: student.lastName,
                    admissionNumber: student.admissionNumber,
                    gender: student.gender,
                    classId: student.classId?._id,
                    className: student.classId ? `${student.classId.name} ${student.classId.section || ''}`.trim() : 'Not Assigned',
                    classLevel: student.classId?.level || 'N/A',
                    classSession: student.classId?.session || 'N/A',
                    classTeacher: student.classId?.teacherId
                        ? `${student.classId.teacherId.firstName || ''} ${student.classId.teacherId.lastName || ''}`.trim()
                        : 'Not Assigned'
                },
                termInfo: {
                    id: resolved.termId,
                    name: resolved.termName
                },
                sessionInfo: {
                    id: resolved.sessionId,
                    name: resolved.sessionName
                },
                subjects: subjectsWithScores,
                otherClassScores: otherClassAssessments.map(a => ({
                    id: a._id,
                    subjectName: a.subjectId?.name || 'Unknown',
                    className: a.classId ? `${a.classId.name} ${a.classId.section || ''}`.trim() : 'N/A',
                    testScore: a.testScore,
                    noteTakingScore: a.noteTakingScore,
                    assignmentScore: a.assignmentScore,
                    totalCA: a.totalCA,
                    examScore: a.examScore,
                    totalScore: a.totalScore,
                    grade: a.grade
                })),
                summary: {
                    totalSubjects: populatedSubjects.length,
                    subjectsWithScores: scoredAssessments.length,
                    subjectsWithoutScores: populatedSubjects.length - scoredAssessments.length,
                    totalScore,
                    averageScore,
                    gradeDistribution,
                    statusBreakdown: {
                        draft: assessments.filter(a => a.status === 'draft').length,
                        submitted: assessments.filter(a => a.status === 'submitted').length,
                        approved: assessments.filter(a => a.status === 'approved').length
                    }
                }
            }
        });

    } catch (error) {
        console.error('[ADMIN STUDENT PROFILE] Error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

// ─────────────────────────────────────────────────────────────
// GET - Get all CA scores for a student (with detailed filters)
// Endpoint: GET /admin/students/:studentId/scores
// Query: classId, subjectId, termId, sessionId, status, page, limit
// ─────────────────────────────────────────────────────────────
app.get('/admin/students/:studentId/scores', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const { studentId } = req.params;
        const { classId, subjectId, termId, sessionId, status, page = 1, limit = 100 } = req.query;

        if (!mongoose.Types.ObjectId.isValid(studentId)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid student ID format.'
            });
        }

        // Verify student exists
        const student = await Student.findOne({
            _id: studentId,
            isDeleted: { $ne: true }
        }).select('firstName lastName admissionNumber classId');

        if (!student) {
            return res.status(404).json({
                success: false,
                message: 'Student not found.'
            });
        }

        // Resolve term/session
        const resolved = await resolveTermAndSession(termId, sessionId);

        // Build query
        const query = {
            studentId: new mongoose.Types.ObjectId(studentId),
            isActive: true
        };

        if (resolved.termId) query.termId = resolved.termId;
        if (resolved.sessionId) query.sessionId = resolved.sessionId;
        if (classId) query.classId = classId;
        if (subjectId) query.subjectId = subjectId;
        if (status) query.status = status;

        const skip = (page - 1) * limit;

        const [assessments, total] = await Promise.all([
            ContinuousAssessment.find(query)
                .populate('classId', 'name level section')
                .populate('subjectId', 'name code')
                .populate('termId', 'name')
                .populate('sessionId', 'name')
                .populate('teacherId', 'firstName lastName')
                .populate('approvedBy', 'name')
                .sort({ updatedAt: -1 })
                .skip(skip)
                .limit(parseInt(limit)),
            ContinuousAssessment.countDocuments(query)
        ]);

        // Format assessments for frontend
        const formattedAssessments = assessments.map(a => ({
            id: a._id,
            studentId: a.studentId,
            classId: a.classId?._id,
            className: a.classId ? `${a.classId.name} ${a.classId.section || ''}`.trim() : 'N/A',
            classLevel: a.classId?.level || 'N/A',
            subjectId: a.subjectId?._id,
            subjectName: a.subjectId?.name || 'Unknown',
            subjectCode: a.subjectId?.code || '',
            termId: a.termId?._id,
            termName: a.termId?.name || 'Unknown',
            sessionId: a.sessionId?._id,
            sessionName: a.sessionId?.name || 'Unknown',
            teacherId: a.teacherId?._id,
            teacherName: a.teacherId ? `${a.teacherId.firstName} ${a.teacherId.lastName}` : 'N/A',
            // ── THE SCORE FIELDS ──
            testScore: a.testScore || 0,
            noteTakingScore: a.noteTakingScore || 0,
            assignmentScore: a.assignmentScore || 0,
            totalCA: a.totalCA || 0,
            examScore: a.examScore || 0,
            totalScore: a.totalScore || 0,
            grade: a.grade || '',
            remark: a.remark || '',
            // ── STATUS ──
            status: a.status || 'draft',
            approvedBy: a.approvedBy?.name || null,
            approvedAt: a.approvedAt || null,
            sourceTestId: a.sourceTestId || null,
            updatedAt: a.updatedAt,
            createdAt: a.createdAt
        }));

        // Calculate summary
        const scoredRecords = assessments.filter(a => a.totalScore > 0);
        const summary = {
            totalRecords: total,
            scoredRecords: scoredRecords.length,
            unscoredRecords: total - scoredRecords.length,
            averageScore: scoredRecords.length > 0
                ? Math.round((scoredRecords.reduce((sum, a) => sum + a.totalScore, 0) / scoredRecords.length) * 100) / 100
                : 0,
            highestScore: scoredRecords.length > 0 ? Math.max(...scoredRecords.map(a => a.totalScore)) : 0,
            lowestScore: scoredRecords.length > 0 ? Math.min(...scoredRecords.map(a => a.totalScore)) : 0,
            statusBreakdown: {
                draft: assessments.filter(a => a.status === 'draft').length,
                submitted: assessments.filter(a => a.status === 'submitted').length,
                approved: assessments.filter(a => a.status === 'approved').length
            }
        };

        res.json({
            success: true,
            data: {
                student: {
                    _id: student._id,
                    firstName: student.firstName,
                    lastName: student.lastName,
                    admissionNumber: student.admissionNumber
                },
                assessments: formattedAssessments,
                summary
            },
            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total,
                pages: Math.ceil(total / limit)
            }
        });

    } catch (error) {
        console.error('[ADMIN STUDENT SCORES] Error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

// ─────────────────────────────────────────────────────────────
// PUT - Edit a specific CA record's scores (admin override)
// Endpoint: PUT /admin/ca/:assessmentId/edit-scores
// Body: { testScore, noteTakingScore, assignmentScore, examScore, status }
// ─────────────────────────────────────────────────────────────
app.put('/admin/ca/:assessmentId/edit-scores', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const { assessmentId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(assessmentId)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid assessment ID format.'
            });
        }

        const assessment = await ContinuousAssessment.findById(assessmentId);

        if (!assessment) {
            return res.status(404).json({
                success: false,
                message: 'Assessment record not found.'
            });
        }

        if (!assessment.isActive) {
            return res.status(400).json({
                success: false,
                message: 'This assessment record has been deactivated.'
            });
        }

        const { testScore, noteTakingScore, assignmentScore, examScore, status } = req.body;

        // Score validation helper
        const validateScore = (score, max, fieldName) => {
            if (score === undefined || score === null) return { valid: true, value: null };
            const num = Number(score);
            if (isNaN(num)) {
                return { valid: false, error: `${fieldName} must be a number.` };
            }
            if (num < 0 || num > max) {
                return { valid: false, error: `${fieldName} must be between 0 and ${max}.` };
            }
            return { valid: true, value: Math.round(num * 100) / 100 };
        };

        // Validate each score field
        const testResult = validateScore(testScore, 20, 'Test Score');
        if (!testResult.valid) {
            return res.status(400).json({ success: false, message: testResult.error });
        }

        const noteResult = validateScore(noteTakingScore, 10, 'Note Taking Score');
        if (!noteResult.valid) {
            return res.status(400).json({ success: false, message: noteResult.error });
        }

        const assignResult = validateScore(assignmentScore, 10, 'Assignment Score');
        if (!assignResult.valid) {
            return res.status(400).json({ success: false, message: assignResult.error });
        }

        const examResult = validateScore(examScore, 60, 'Exam Score');
        if (!examResult.valid) {
            return res.status(400).json({ success: false, message: examResult.error });
        }

        // Validate status if provided
        if (status !== undefined && !['draft', 'submitted', 'approved'].includes(status)) {
            return res.status(400).json({
                success: false,
                message: 'Status must be one of: draft, submitted, approved.'
            });
        }

        // Store old values for logging
        const oldValues = {
            testScore: assessment.testScore,
            noteTakingScore: assessment.noteTakingScore,
            assignmentScore: assessment.assignmentScore,
            totalCA: assessment.totalCA,
            examScore: assessment.examScore,
            totalScore: assessment.totalScore,
            grade: assessment.grade,
            status: assessment.status
        };

        // Update scores
        if (testResult.value !== null) assessment.testScore = testResult.value;
        if (noteResult.value !== null) assessment.noteTakingScore = noteResult.value;
        if (assignResult.value !== null) assessment.assignmentScore = assignResult.value;
        if (examResult.value !== null) assessment.examScore = examResult.value;

        // Recalculate CA total
        assessment.totalCA = (assessment.testScore || 0) + (assessment.noteTakingScore || 0) + (assessment.assignmentScore || 0);

        // Recalculate total score
        assessment.totalScore = assessment.totalCA + (assessment.examScore || 0);

        // Recalculate grade
        const { grade, remark } = await calculateGrade(assessment.totalScore);
        assessment.grade = grade;
        assessment.remark = remark;

        // Handle status changes
        if (status === 'approved') {
            assessment.status = 'approved';
            assessment.approvedBy = req.user.id;
            assessment.approvedAt = new Date();
        } else if (status === 'submitted') {
            assessment.status = 'submitted';
            // Keep approvedBy/approvedAt if previously approved
        } else if (status === 'draft') {
            assessment.status = 'draft';
            // Clear approval if reverting to draft
            if (oldValues.status === 'approved') {
                assessment.approvedBy = undefined;
                assessment.approvedAt = undefined;
            }
        }

        await assessment.save();

        // Populate for response
        await assessment.populate([
            'studentId',
            'classId',
            'subjectId',
            'termId',
            'sessionId',
            'teacherId',
            'approvedBy'
        ]);

        // Log the change
        console.log(`[ADMIN EDIT SCORES] Assessment ${assessmentId} edited by admin ${req.user.id}:`);
        console.log(`  Student: ${assessment.studentId?.firstName || 'Unknown'} ${assessment.studentId?.lastName || ''}`);
        console.log(`  Subject: ${assessment.subjectId?.name || 'Unknown'}`);
        console.log(`  OLD: Test=${oldValues.testScore}, Note=${oldValues.noteTakingScore}, Assign=${oldValues.assignmentScore}, Exam=${oldValues.examScore}, Total=${oldValues.totalScore}, Grade=${oldValues.grade}`);
        console.log(`  NEW: Test=${assessment.testScore}, Note=${assessment.noteTakingScore}, Assign=${assessment.assignmentScore}, Exam=${assessment.examScore}, Total=${assessment.totalScore}, Grade=${assessment.grade}`);
        console.log(`  Status: ${oldValues.status} -> ${assessment.status}`);

        res.json({
            success: true,
            message: 'Scores updated successfully.',
            data: {
                id: assessment._id,
                studentId: assessment.studentId?._id,
                studentName: assessment.studentId ? `${assessment.studentId.firstName} ${assessment.studentId.lastName}` : 'Unknown',
                classId: assessment.classId?._id,
                className: assessment.classId ? `${assessment.classId.name} ${assessment.classId.section || ''}`.trim() : 'N/A',
                subjectId: assessment.subjectId?._id,
                subjectName: assessment.subjectId?.name || 'Unknown',
                termName: assessment.termId?.name || 'Unknown',
                sessionName: assessment.sessionId?.name || 'Unknown',
                // ── SCORES ──
                testScore: assessment.testScore,
                noteTakingScore: assessment.noteTakingScore,
                assignmentScore: assessment.assignmentScore,
                totalCA: assessment.totalCA,
                examScore: assessment.examScore,
                totalScore: assessment.totalScore,
                grade: assessment.grade,
                remark: assessment.remark,
                // ── STATUS ──
                status: assessment.status,
                approvedBy: assessment.approvedBy?.name || null,
                approvedAt: assessment.approvedAt,
                updatedAt: assessment.updatedAt
            }
        });

    } catch (error) {
        console.error('[ADMIN EDIT SCORES] Error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

// ─────────────────────────────────────────────────────────────
// POST - Create or update (upsert) a CA record for a student
// Endpoint: POST /admin/ca/upsert
// Body: { studentId, classId, subjectId, termId, sessionId, teacherId, testScore, noteTakingScore, assignmentScore, examScore, status }
// ─────────────────────────────────────────────────────────────
app.post('/admin/ca/upsert', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const {
            studentId, classId, subjectId, termId, sessionId, teacherId,
            testScore, noteTakingScore, assignmentScore, examScore, status
        } = req.body;

        // Validate required fields
        if (!studentId || !classId || !subjectId || !termId || !sessionId) {
            return res.status(400).json({
                success: false,
                message: 'studentId, classId, subjectId, termId, and sessionId are required.'
            });
        }

        // Validate ObjectIds
        const ids = { studentId, classId, subjectId, termId, sessionId };
        for (const [name, id] of Object.entries(ids)) {
            if (!mongoose.Types.ObjectId.isValid(id)) {
                return res.status(400).json({
                    success: false,
                    message: `Invalid ${name} format.`
                });
            }
        }

        // Verify references exist
        const [student, classExists, subject, term, session] = await Promise.all([
            Student.findOne({ _id: studentId, isDeleted: { $ne: true } }),
            Class.findById(classId),
            Subject.findById(subjectId),
            Term.findById(termId),
            Session.findById(sessionId)
        ]);

        if (!student) {
            return res.status(404).json({ success: false, message: 'Student not found or has been deleted.' });
        }
        if (!classExists) {
            return res.status(404).json({ success: false, message: 'Class not found.' });
        }
        if (!subject) {
            return res.status(404).json({ success: false, message: 'Subject not found.' });
        }
        if (!term) {
            return res.status(404).json({ success: false, message: 'Term not found.' });
        }
        if (!session) {
            return res.status(404).json({ success: false, message: 'Session not found.' });
        }

        // Score validation
        const validateScore = (score, max, fieldName) => {
            if (score === undefined || score === null) return 0;
            const num = Number(score);
            if (isNaN(num)) throw new Error(`${fieldName} must be a number.`);
            if (num < 0 || num > max) throw new Error(`${fieldName} must be between 0 and ${max}.`);
            return Math.round(num * 100) / 100;
        };

        try {
            const validatedTest = validateScore(testScore, 20, 'Test Score');
            const validatedNote = validateScore(noteTakingScore, 10, 'Note Taking Score');
            const validatedAssign = validateScore(assignmentScore, 10, 'Assignment Score');
            const validatedExam = validateScore(examScore, 60, 'Exam Score');
        } catch (validationError) {
            return res.status(400).json({
                success: false,
                message: validationError.message
            });
        }

        const finalTestScore = validateScore(testScore, 20, 'Test Score');
        const finalNoteScore = validateScore(noteTakingScore, 10, 'Note Taking Score');
        const finalAssignScore = validateScore(assignmentScore, 10, 'Assignment Score');
        const finalExamScore = validateScore(examScore, 60, 'Exam Score');

        const totalCA = finalTestScore + finalNoteScore + finalAssignScore;
        const totalScore = totalCA + finalExamScore;
        const { grade, remark } = await calculateGrade(totalScore);

        // Find existing record
        const existing = await ContinuousAssessment.findOne({
            studentId,
            classId,
            subjectId,
            termId,
            sessionId
        });

        let assessment;
        let action;

        if (existing) {
            // Update existing
            existing.testScore = finalTestScore;
            existing.noteTakingScore = finalNoteScore;
            existing.assignmentScore = finalAssignScore;
            existing.totalCA = totalCA;
            existing.examScore = finalExamScore;
            existing.totalScore = totalScore;
            existing.grade = grade;
            existing.remark = remark;

            // Optionally update teacher
            if (teacherId) {
                existing.teacherId = teacherId;
            }

            // Handle status
            if (status === 'approved') {
                existing.status = 'approved';
                existing.approvedBy = req.user.id;
                existing.approvedAt = new Date();
            } else if (status) {
                existing.status = status;
                if (status === 'draft' && existing.status === 'approved') {
                    existing.approvedBy = undefined;
                    existing.approvedAt = undefined;
                }
            }

            await existing.save();
            assessment = existing;
            action = 'updated';
        } else {
            // Create new
            const finalStatus = status || 'draft';
            const newAssessment = new ContinuousAssessment({
                studentId,
                classId,
                subjectId,
                termId,
                sessionId,
                teacherId: teacherId || null,
                testScore: finalTestScore,
                noteTakingScore: finalNoteScore,
                assignmentScore: finalAssignScore,
                totalCA,
                examScore: finalExamScore,
                totalScore,
                grade,
                remark,
                status: finalStatus
            });

            if (finalStatus === 'approved') {
                newAssessment.approvedBy = req.user.id;
                newAssessment.approvedAt = new Date();
            }

            await newAssessment.save();
            assessment = newAssessment;
            action = 'created';
        }

        // Populate for response
        await assessment.populate([
            'studentId',
            'classId',
            'subjectId',
            'termId',
            'sessionId',
            'teacherId',
            'approvedBy'
        ]);

        console.log(`[ADMIN UPSERT CA] ${action.toUpperCase()} CA for student ${student.firstName} ${student.lastName}, subject ${subject.name}`);

        res.status(action === 'created' ? 201 : 200).json({
            success: true,
            message: `Assessment ${action} successfully.`,
            data: {
                id: assessment._id,
                action,
                studentId: assessment.studentId?._id,
                studentName: assessment.studentId ? `${assessment.studentId.firstName} ${assessment.studentId.lastName}` : 'Unknown',
                admissionNumber: assessment.studentId?.admissionNumber,
                classId: assessment.classId?._id,
                className: assessment.classId ? `${assessment.classId.name} ${assessment.classId.section || ''}`.trim() : 'N/A',
                subjectId: assessment.subjectId?._id,
                subjectName: assessment.subjectId?.name || 'Unknown',
                termName: assessment.termId?.name || 'Unknown',
                sessionName: assessment.sessionId?.name || 'Unknown',
                testScore: assessment.testScore,
                noteTakingScore: assessment.noteTakingScore,
                assignmentScore: assessment.assignmentScore,
                totalCA: assessment.totalCA,
                examScore: assessment.examScore,
                totalScore: assessment.totalScore,
                grade: assessment.grade,
                remark: assessment.remark,
                status: assessment.status,
                approvedBy: assessment.approvedBy?.name || null,
                updatedAt: assessment.updatedAt
            }
        });

    } catch (error) {
        console.error('[ADMIN UPSERT CA] Error:', error);
        if (error.code === 11000) {
            return res.status(400).json({
                success: false,
                message: 'An assessment already exists for this student/subject/term/session combination. Use PUT /admin/ca/:id/edit-scores instead.'
            });
        }
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

// ─────────────────────────────────────────────────────────────
// POST - Bulk edit multiple students' scores at once
// Endpoint: POST /admin/ca/bulk-edit-scores
// Body: { 
//   termId, sessionId, classId, subjectId,
//   edits: [
//     { studentId, testScore?, noteTakingScore?, assignmentScore?, examScore?, status? },
//     ...
//   ]
// }
// ─────────────────────────────────────────────────────────────
app.post('/admin/ca/bulk-edit-scores', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const { termId, sessionId, classId, subjectId, edits, approveAfterEdit } = req.body;

        // Validate required fields
        if (!termId || !sessionId || !subjectId || !edits || !Array.isArray(edits)) {
            return res.status(400).json({
                success: false,
                message: 'termId, sessionId, subjectId, and edits array are required.'
            });
        }

        if (edits.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'edits array cannot be empty.'
            });
        }

        if (edits.length > 200) {
            return res.status(400).json({
                success: false,
                message: 'Maximum 200 edits per request.'
            });
        }

        // Validate ObjectIds
        for (const [name, id] of Object.entries({ termId, sessionId, subjectId })) {
            if (!mongoose.Types.ObjectId.isValid(id)) {
                return res.status(400).json({
                    success: false,
                    message: `Invalid ${name} format.`
                });
            }
        }

        // Score validation helper
        const validateScore = (score, max) => {
            if (score === undefined || score === null) return null;
            const num = Number(score);
            if (isNaN(num) || num < 0 || num > max) return undefined; // undefined = invalid
            return Math.round(num * 100) / 100;
        };

        const results = [];
        const errors = [];
        let created = 0;
        let updated = 0;
        let failed = 0;

        for (let i = 0; i < edits.length; i++) {
            const edit = edits[i];

            if (!edit.studentId) {
                errors.push({ index: i, message: 'studentId is required.' });
                failed++;
                continue;
            }

            if (!mongoose.Types.ObjectId.isValid(edit.studentId)) {
                errors.push({ index: i, studentId: edit.studentId, message: 'Invalid studentId format.' });
                failed++;
                continue;
            }

            // Validate scores
            const testScore = validateScore(edit.testScore, 20);
            const noteScore = validateScore(edit.noteTakingScore, 10);
            const assignScore = validateScore(edit.assignmentScore, 10);
            const examScore = validateScore(edit.examScore, 60);

            if (edit.testScore !== undefined && testScore === undefined) {
                errors.push({ index: i, studentId: edit.studentId, message: 'testScore must be between 0 and 20.' });
                failed++;
                continue;
            }
            if (edit.noteTakingScore !== undefined && noteScore === undefined) {
                errors.push({ index: i, studentId: edit.studentId, message: 'noteTakingScore must be between 0 and 10.' });
                failed++;
                continue;
            }
            if (edit.assignmentScore !== undefined && assignScore === undefined) {
                errors.push({ index: i, studentId: edit.studentId, message: 'assignmentScore must be between 0 and 10.' });
                failed++;
                continue;
            }
            if (edit.examScore !== undefined && examScore === undefined) {
                errors.push({ index: i, studentId: edit.studentId, message: 'examScore must be between 0 and 60.' });
                failed++;
                continue;
            }

            try {
                // Determine classId for this student
                const studentClassId = classId || (await Student.findById(edit.studentId).select('classId')).classId;

                if (!studentClassId) {
                    errors.push({ index: i, studentId: edit.studentId, message: 'Student is not assigned to any class.' });
                    failed++;
                    continue;
                }

                // Find or create assessment
                const existing = await ContinuousAssessment.findOne({
                    studentId: edit.studentId,
                    classId: studentClassId,
                    subjectId,
                    termId,
                    sessionId
                });

                const finalTestScore = testScore !== null ? testScore : (existing?.testScore || 0);
                const finalNoteScore = noteScore !== null ? noteScore : (existing?.noteTakingScore || 0);
                const finalAssignScore = assignScore !== null ? assignScore : (existing?.assignmentScore || 0);
                const finalExamScore = examScore !== null ? examScore : (existing?.examScore || 0);

                const totalCA = finalTestScore + finalNoteScore + finalAssignScore;
                const totalScore = totalCA + finalExamScore;
                const { grade, remark } = await calculateGrade(totalScore);

                const finalStatus = edit.status || (existing?.status || 'draft');

                if (existing) {
                    existing.testScore = finalTestScore;
                    existing.noteTakingScore = finalNoteScore;
                    existing.assignmentScore = finalAssignScore;
                    existing.totalCA = totalCA;
                    existing.examScore = finalExamScore;
                    existing.totalScore = totalScore;
                    existing.grade = grade;
                    existing.remark = remark;
                    existing.status = finalStatus;

                    if (approveAfterEdit || finalStatus === 'approved') {
                        existing.status = 'approved';
                        existing.approvedBy = req.user.id;
                        existing.approvedAt = new Date();
                    }

                    await existing.save();
                    updated++;
                    results.push({
                        studentId: edit.studentId,
                        action: 'updated',
                        totalScore,
                        grade
                    });
                } else {
                    const newAssessment = new ContinuousAssessment({
                        studentId: edit.studentId,
                        classId: studentClassId,
                        subjectId,
                        termId,
                        sessionId,
                        testScore: finalTestScore,
                        noteTakingScore: finalNoteScore,
                        assignmentScore: finalAssignScore,
                        totalCA,
                        examScore: finalExamScore,
                        totalScore,
                        grade,
                        remark,
                        status: approveAfterEdit ? 'approved' : finalStatus
                    });

                    if (approveAfterEdit) {
                        newAssessment.approvedBy = req.user.id;
                        newAssessment.approvedAt = new Date();
                    }

                    await newAssessment.save();
                    created++;
                    results.push({
                        studentId: edit.studentId,
                        action: 'created',
                        totalScore,
                        grade
                    });
                }

            } catch (err) {
                errors.push({ index: i, studentId: edit.studentId, message: err.message });
                failed++;
            }
        }

        console.log(`[ADMIN BULK EDIT] Created: ${created}, Updated: ${updated}, Failed: ${failed}`);

        res.json({
            success: true,
            message: `Bulk edit completed. Created: ${created}, Updated: ${updated}, Failed: ${failed}.`,
            data: {
                summary: { created, updated, failed, total: edits.length },
                results,
                errors: errors.length > 0 ? errors : undefined
            }
        });

    } catch (error) {
        console.error('[ADMIN BULK EDIT] Error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

// ─────────────────────────────────────────────────────────────
// GET - Search students by name or admission number (for admin UI)
// Endpoint: GET /admin/students/search
// Query: q (search query), limit
// ─────────────────────────────────────────────────────────────
app.get('/admin/students/search', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const { q, limit = 20 } = req.query;

        if (!q || q.trim().length < 2) {
            return res.status(400).json({
                success: false,
                message: 'Search query must be at least 2 characters.'
            });
        }

        const searchRegex = new RegExp(q.trim(), 'i');

        const students = await Student.find({
            isDeleted: { $ne: true },
            $or: [
                { firstName: searchRegex },
                { lastName: searchRegex },
                { admissionNumber: searchRegex }
            ]
        })
            .populate('classId', 'name level section')
            .select('firstName lastName admissionNumber gender classId')
            .sort({ lastName: 1, firstName: 1 })
            .limit(parseInt(limit));

        res.json({
            success: true,
            data: students.map(s => ({
                _id: s._id,
                firstName: s.firstName,
                lastName: s.lastName,
                admissionNumber: s.admissionNumber,
                gender: s.gender,
                classId: s.classId?._id,
                className: s.classId ? `${s.classId.name} ${s.classId.section || ''}`.trim() : 'Not Assigned',
                classLevel: s.classId?.level || ''
            })),
            meta: {
                query: q,
                resultCount: students.length
            }
        });

    } catch (error) {
        console.error('[ADMIN STUDENT SEARCH] Error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

// ─────────────────────────────────────────────────────────────
// DELETE - Delete a CA record (admin override - can delete approved)
// Endpoint: DELETE /admin/ca/:assessmentId/force-delete
// ─────────────────────────────────────────────────────────────
app.delete('/admin/ca/:assessmentId/force-delete', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const { assessmentId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(assessmentId)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid assessment ID format.'
            });
        }

        const assessment = await ContinuousAssessment.findById(assessmentId)
            .populate('studentId', 'firstName lastName admissionNumber')
            .populate('subjectId', 'name');

        if (!assessment) {
            return res.status(404).json({
                success: false,
                message: 'Assessment record not found.'
            });
        }

        const studentName = assessment.studentId
            ? `${assessment.studentId.firstName} ${assessment.studentId.lastName}`
            : 'Unknown';
        const subjectName = assessment.subjectId?.name || 'Unknown';

        await ContinuousAssessment.findByIdAndDelete(assessmentId);

        console.log(`[ADMIN FORCE DELETE] Deleted CA for ${studentName}, subject: ${subjectName}`);

        res.json({
            success: true,
            message: `Assessment record deleted for ${studentName} (${subjectName}).`,
            data: {
                deletedId: assessmentId,
                studentName,
                subjectName
            }
        });

    } catch (error) {
        console.error('[ADMIN FORCE DELETE] Error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

// ─────────────────────────────────────────────────────────────
// GET - Get all subjects a student has scores for (across all classes/terms)
// Endpoint: GET /admin/students/:studentId/all-subject-scores
// Query: termId, sessionId (optional - if not provided, returns all)
// ─────────────────────────────────────────────────────────────
app.get('/admin/students/:studentId/all-subject-scores', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const { studentId } = req.params;
        const { termId, sessionId } = req.query;

        if (!mongoose.Types.ObjectId.isValid(studentId)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid student ID format.'
            });
        }

        const student = await Student.findOne({
            _id: studentId,
            isDeleted: { $ne: true }
        }).select('firstName lastName admissionNumber classId');

        if (!student) {
            return res.status(404).json({
                success: false,
                message: 'Student not found.'
            });
        }

        const query = {
            studentId: new mongoose.Types.ObjectId(studentId),
            isActive: true
        };

        if (termId) query.termId = termId;
        if (sessionId) query.sessionId = sessionId;

        const assessments = await ContinuousAssessment.find(query)
            .populate('classId', 'name level section session')
            .populate('subjectId', 'name code')
            .populate('termId', 'name')
            .populate('sessionId', 'name')
            .populate('teacherId', 'firstName lastName')
            .sort({ 'sessionId.name': -1, 'termId.name': -1, 'subjectId.name': 1 });

        // Group by term/session for organized view
        const groupedByTermSession = {};

        assessments.forEach(a => {
            const termKey = a.termId?._id?.toString() || 'unknown';
            const sessionKey = a.sessionId?._id?.toString() || 'unknown';
            const groupKey = `${termKey}::${sessionKey}`;

            if (!groupedByTermSession[groupKey]) {
                groupedByTermSession[groupKey] = {
                    termId: a.termId?._id,
                    termName: a.termId?.name || 'Unknown',
                    sessionId: a.sessionId?._id,
                    sessionName: a.sessionId?.name || 'Unknown',
                    subjects: [],
                    totalScore: 0,
                    subjectCount: 0
                };
            }

            groupedByTermSession[groupKey].subjects.push({
                id: a._id,
                classId: a.classId?._id,
                className: a.classId ? `${a.classId.name} ${a.classId.section || ''}`.trim() : 'N/A',
                subjectId: a.subjectId?._id,
                subjectName: a.subjectId?.name || 'Unknown',
                subjectCode: a.subjectId?.code || '',
                teacherName: a.teacherId ? `${a.teacherId.firstName} ${a.teacherId.lastName}` : 'N/A',
                testScore: a.testScore || 0,
                noteTakingScore: a.noteTakingScore || 0,
                assignmentScore: a.assignmentScore || 0,
                totalCA: a.totalCA || 0,
                examScore: a.examScore || 0,
                totalScore: a.totalScore || 0,
                grade: a.grade || '',
                status: a.status
            });

            if (a.totalScore > 0) {
                groupedByTermSession[groupKey].totalScore += a.totalScore;
                groupedByTermSession[groupKey].subjectCount++;
            }
        });

        // Calculate averages for each group
        Object.values(groupedByTermSession).forEach(group => {
            group.averageScore = group.subjectCount > 0
                ? Math.round((group.totalScore / group.subjectCount) * 100) / 100
                : 0;
        });

        // Sort groups by term/session name descending (most recent first)
        const sortedGroups = Object.values(groupedByTermSession).sort((a, b) => {
            if (a.sessionName !== b.sessionName) return b.sessionName.localeCompare(a.sessionName);
            return b.termName.localeCompare(a.termName);
        });

        res.json({
            success: true,
            data: {
                student: {
                    _id: student._id,
                    firstName: student.firstName,
                    lastName: student.lastName,
                    admissionNumber: student.admissionNumber,
                    currentClassId: student.classId
                },
                termSessions: sortedGroups,
                totalAssessments: assessments.length
            }
        });

    } catch (error) {
        console.error('[ADMIN ALL SUBJECT SCORES] Error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});


// ===================================================================
// *** END OF ADMIN STUDENT SCORES MANAGEMENT ***
// ===================================================================
// ===================================================================
// *** END OF CLEAR APPROVAL STATUS ROUTES ***
// ===================================================================

// ===================================================================
// *** END OF TEACHER BROADSHEET ROUTE ***
// ===================================================================

// ... all your routes ...

// ==========================================
// 🛑 ADD THESE HANDLERS AT THE VERY BOTTOM
// ==========================================
// ===================================================================
// *** STUDENT CLASSES AND SCORES MANAGEMENT ***
// Fetch, Edit, Delete, and Update student scores
// ===================================================================

// ─────────────────────────────────────────────────────────────
// GET - Get all students with their classes and scores
// Endpoint: GET /api/students-classes-scores
// Query: termId, sessionId, classId, subjectId, status, page, limit, search
// ─────────────────────────────────────────────────────────────
    app.get('/api/students-classes-scores', authenticateToken, async (req, res) => {
        try {
            const { 
                termId, sessionId, classId, subjectId, status, 
                page = 1, limit = 50, search 
            } = req.query;

            // Role-based access
            if (!['admin', 'teacher'].includes(req.user.role)) {
                return res.status(403).json({
                    success: false,
                    message: 'Access denied. Admin or Teacher role required.'
                });
            }

            // Resolve term and session
            const resolved = await resolveTermAndSession(termId, sessionId);

            // Build base query
            const query = { isActive: true };

            if (resolved.termId) query.termId = resolved.termId;
            if (resolved.sessionId) query.sessionId = resolved.sessionId;
            if (classId) query.classId = classId;
            if (subjectId) query.subjectId = subjectId;
            if (status) query.status = status;

            // Teachers can only see their own assigned classes/subjects
            if (req.user.role === 'teacher') {
                const teacherAssignments = await TeacherAssignment.find({
                    teacher_id: req.user.id,
                    isActive: true
                });

                if (teacherAssignments.length === 0) {
                    return res.json({
                        success: true,
                        data: [],
                        pagination: { page: 1, limit: parseInt(limit), total: 0, pages: 0 },
                        message: 'No assignments found for this teacher.'
                    });
                }

                const classSubjectCombinations = teacherAssignments.map(a => ({
                    classId: a.class_id,
                    subjectId: a.subject_id
                }));

                const orConditions = classSubjectCombinations
                    .filter(c => c.classId && c.subjectId)
                    .map(c => ({
                        classId: c.classId,
                        subjectId: c.subjectId
                    }));

                if (orConditions.length > 0) {
                    query.$or = orConditions;
                }
            }

            // Handle search
            if (search) {
                const students = await Student.find({
                    $or: [
                        { firstName: { $regex: search, $options: 'i' } },
                        { lastName: { $regex: search, $options: 'i' } },
                        { admissionNumber: { $regex: search, $options: 'i' } }
                    ],
                    isDeleted: { $ne: true }
                }).select('_id');

                if (students.length > 0) {
                    query.studentId = { $in: students.map(s => s._id) };
                } else {
                    return res.json({
                        success: true,
                        data: [],
                        pagination: { page: 1, limit: parseInt(limit), total: 0, pages: 0 },
                        message: 'No students match your search.'
                    });
                }
            }

            const skip = (page - 1) * limit;

            const [assessments, total] = await Promise.all([
                ContinuousAssessment.find(query)
                    .populate('studentId', 'firstName lastName admissionNumber gender classId')
                    .populate('classId', 'name level section session')
                    .populate('subjectId', 'name code')
                    .populate('termId', 'name')
                    .populate('sessionId', 'name')
                    .populate('teacherId', 'firstName lastName')
                    .populate('approvedBy', 'name')
                    .sort({ 'studentId.lastName': 1, 'studentId.firstName': 1, 'subjectId.name': 1 })
                    .skip(skip)
                    .limit(parseInt(limit)),
                ContinuousAssessment.countDocuments(query)
            ]);

            // Format the response
            const formattedData = assessments.map(a => ({
                id: a._id,
                student: {
                    id: a.studentId?._id,
                    firstName: a.studentId?.firstName,
                    lastName: a.studentId?.lastName,
                    fullName: a.studentId ? `${a.studentId.lastName} ${a.studentId.firstName}` : 'Unknown',
                    admissionNumber: a.studentId?.admissionNumber,
                    gender: a.studentId?.gender
                },
                class: {
                    id: a.classId?._id,
                    name: a.classId?.name,
                    level: a.classId?.level,
                    section: a.classId?.section,
                    session: a.classId?.session,
                    fullName: a.classId ? `${a.classId.name} ${a.classId.section || ''}`.trim() : 'N/A'
                },
                subject: {
                    id: a.subjectId?._id,
                    name: a.subjectId?.name,
                    code: a.subjectId?.code
                },
                teacher: {
                    id: a.teacherId?._id,
                    name: a.teacherId ? `${a.teacherId.firstName} ${a.teacherId.lastName}` : 'N/A'
                },
                term: {
                    id: a.termId?._id,
                    name: a.termId?.name
                },
                session: {
                    id: a.sessionId?._id,
                    name: a.sessionId?.name
                },
                scores: {
                    testScore: a.testScore || 0,
                    noteTakingScore: a.noteTakingScore || 0,
                    assignmentScore: a.assignmentScore || 0,
                    totalCA: a.totalCA || 0,
                    examScore: a.examScore || 0,
                    totalScore: a.totalScore || 0
                },
                grade: a.grade || '',
                remark: a.remark || '',
                status: a.status || 'draft',
                approvedBy: a.approvedBy?.name || null,
                approvedAt: a.approvedAt,
                updatedAt: a.updatedAt,
                createdAt: a.createdAt
            }));

            // Calculate summary statistics
            const scoredRecords = assessments.filter(a => a.totalScore > 0);
            const summary = {
                totalRecords: total,
                scoredRecords: scoredRecords.length,
                averageScore: scoredRecords.length > 0
                    ? Math.round((scoredRecords.reduce((sum, a) => sum + a.totalScore, 0) / scoredRecords.length) * 100) / 100
                    : 0,
                highestScore: scoredRecords.length > 0 ? Math.max(...scoredRecords.map(a => a.totalScore)) : 0,
                lowestScore: scoredRecords.length > 0 ? Math.min(...scoredRecords.map(a => a.totalScore)) : 0,
                statusBreakdown: {
                    draft: assessments.filter(a => a.status === 'draft').length,
                    submitted: assessments.filter(a => a.status === 'submitted').length,
                    approved: assessments.filter(a => a.status === 'approved').length
                }
            };

            res.json({
                success: true,
                data: formattedData,
                summary,
                pagination: {
                    page: parseInt(page),
                    limit: parseInt(limit),
                    total,
                    pages: Math.ceil(total / limit)
                },
                meta: {
                    termName: resolved.termName,
                    sessionName: resolved.sessionName,
                    termId: resolved.termId,
                    sessionId: resolved.sessionId
                }
            });

        } catch (error) {
            console.error('[STUDENTS CLASSES SCORES] Error:', error);
            res.status(500).json({
                success: false,
                message: 'Internal server error',
                error: error.message
            });
        }
    });

    // ─────────────────────────────────────────────────────────────
    // GET - Get a single student's complete classes and scores
    // Endpoint: GET /api/students-classes-scores/:studentId
    // Query: termId, sessionId, classId, subjectId, status
    // ─────────────────────────────────────────────────────────────
    app.get('/api/students-classes-scores/:studentId', authenticateToken, async (req, res) => {
        try {
            const { studentId } = req.params;
            const { termId, sessionId, classId, subjectId, status } = req.query;

            // Validate studentId
            if (!mongoose.Types.ObjectId.isValid(studentId)) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid student ID format.'
                });
            }

            // Students can only view their own data
            if (req.user.role === 'student' && req.user.id !== studentId) {
                return res.status(403).json({
                    success: false,
                    message: 'Access denied. You can only view your own scores.'
                });
            }

            // Verify student exists
            const student = await Student.findOne({
                _id: studentId,
                isDeleted: { $ne: true }
            }).populate('classId', 'name level section session subjects teacherId');

            if (!student) {
                return res.status(404).json({
                    success: false,
                    message: 'Student not found.'
                });
            }

            // Resolve term and session
            const resolved = await resolveTermAndSession(termId, sessionId);

            if (!resolved.termId || !resolved.sessionId) {
                return res.status(400).json({
                    success: false,
                    message: 'No valid term or session found.'
                });
            }

            // Build query
            const query = {
                studentId: new mongoose.Types.ObjectId(studentId),
                termId: resolved.termId,
                sessionId: resolved.sessionId,
                isActive: true
            };

            if (classId) query.classId = classId;
            if (subjectId) query.subjectId = subjectId;
            if (status && req.user.role !== 'student') query.status = status;

            // Students only see approved scores
            if (req.user.role === 'student') {
                query.status = 'approved';
            }

            // Get all assessments for this student
            const assessments = await ContinuousAssessment.find(query)
                .populate('classId', 'name level section session')
                .populate('subjectId', 'name code')
                .populate('termId', 'name')
                .populate('sessionId', 'name')
                .populate('teacherId', 'firstName lastName')
                .populate('approvedBy', 'name')
                .sort({ 'subjectId.name': 1 });

            // Get subjects from the student's class
            const classSubjects = student.classId?.subjects || [];
            const populatedSubjects = await Subject.find({
                _id: { $in: classSubjects }
            }).select('name code').sort({ name: 1 });

            // Build subjects with scores
            const subjectsWithScores = populatedSubjects.map(subject => {
                const assessment = assessments.find(
                    a => a.subjectId && a.subjectId._id.toString() === subject._id.toString()
                );

                return {
                    subjectId: subject._id,
                    subjectName: subject.name,
                    subjectCode: subject.code,
                    hasScore: !!assessment,
                    assessment: assessment ? {
                        id: assessment._id,
                        testScore: assessment.testScore || 0,
                        noteTakingScore: assessment.noteTakingScore || 0,
                        assignmentScore: assessment.assignmentScore || 0,
                        totalCA: assessment.totalCA || 0,
                        examScore: assessment.examScore || 0,
                        totalScore: assessment.totalScore || 0,
                        grade: assessment.grade || '',
                        remark: assessment.remark || '',
                        status: assessment.status,
                        teacherName: assessment.teacherId ? `${assessment.teacherId.firstName} ${assessment.teacherId.lastName}` : 'N/A',
                        approvedBy: assessment.approvedBy?.name || null,
                        updatedAt: assessment.updatedAt
                    } : null
                };
            });

            // Also get scores from other classes (if student was transferred)
            const otherClassScores = assessments.filter(
                a => !student.classId || !a.classId || a.classId._id.toString() !== student.classId._id.toString()
            ).map(a => ({
                id: a._id,
                classId: a.classId?._id,
                className: a.classId ? `${a.classId.name} ${a.classId.section || ''}`.trim() : 'N/A',
                subjectId: a.subjectId?._id,
                subjectName: a.subjectId?.name || 'Unknown',
                subjectCode: a.subjectId?.code || '',
                testScore: a.testScore || 0,
                noteTakingScore: a.noteTakingScore || 0,
                assignmentScore: a.assignmentScore || 0,
                totalCA: a.totalCA || 0,
                examScore: a.examScore || 0,
                totalScore: a.totalScore || 0,
                grade: a.grade || '',
                status: a.status
            }));

            // Calculate summary
            const scoredAssessments = assessments.filter(a => a.totalScore > 0);
            const totalScore = scoredAssessments.reduce((sum, a) => sum + a.totalScore, 0);
            const averageScore = scoredAssessments.length > 0
                ? Math.round((totalScore / scoredAssessments.length) * 100) / 100
                : 0;

            // Grade distribution
            const gradeDistribution = {};
            scoredAssessments.forEach(a => {
                const g = a.grade || 'N/A';
                gradeDistribution[g] = (gradeDistribution[g] || 0) + 1;
            });

            res.json({
                success: true,
                data: {
                    student: {
                        _id: student._id,
                        firstName: student.firstName,
                        lastName: student.lastName,
                        admissionNumber: student.admissionNumber,
                        gender: student.gender,
                        class: student.classId ? {
                            id: student.classId._id,
                            name: student.classId.name,
                            level: student.classId.level,
                            section: student.classId.section,
                            session: student.classId.session,
                            fullName: `${student.classId.name} ${student.classId.section || ''}`.trim(),
                            teacher: student.classId.teacherId
                                ? `${student.classId.teacherId.firstName || ''} ${student.classId.teacherId.lastName || ''}`.trim()
                                : 'Not Assigned'
                        } : null
                    },
                    term: {
                        id: resolved.termId,
                        name: resolved.termName
                    },
                    session: {
                        id: resolved.sessionId,
                        name: resolved.sessionName
                    },
                    subjects: subjectsWithScores,
                    otherClassScores,
                    summary: {
                        totalSubjects: populatedSubjects.length,
                        subjectsWithScores: scoredAssessments.length,
                        subjectsWithoutScores: populatedSubjects.length - scoredAssessments.length,
                        totalScore,
                        averageScore,
                        highestScore: scoredAssessments.length > 0 ? Math.max(...scoredAssessments.map(a => a.totalScore)) : 0,
                        lowestScore: scoredAssessments.length > 0 ? Math.min(...scoredAssessments.map(a => a.totalScore)) : 0,
                        gradeDistribution,
                        statusBreakdown: {
                            draft: assessments.filter(a => a.status === 'draft').length,
                            submitted: assessments.filter(a => a.status === 'submitted').length,
                            approved: assessments.filter(a => a.status === 'approved').length
                        }
                    }
                }
            });

        } catch (error) {
            console.error('[STUDENT CLASSES SCORES] Error:', error);
            res.status(500).json({
                success: false,
                message: 'Internal server error',
                error: error.message
            });
        }
    });

    // ─────────────────────────────────────────────────────────────
    // POST - Create a new score record for a student
    // Endpoint: POST /api/students-classes-scores
    // Body: { 
    //   studentId, classId, subjectId, termId, sessionId, teacherId,
    //   testScore, noteTakingScore, assignmentScore, examScore, status
    // }
    // ─────────────────────────────────────────────────────────────
    app.post('/api/students-classes-scores', authenticateToken, async (req, res) => {
        try {
            const {
                studentId, classId, subjectId, termId, sessionId, teacherId,
                testScore, noteTakingScore, assignmentScore, examScore, status
            } = req.body;

            // Role check
            if (!['admin', 'teacher'].includes(req.user.role)) {
                return res.status(403).json({
                    success: false,
                    message: 'Access denied.'
                });
            }

            // Validate required fields
            if (!studentId || !classId || !subjectId || !termId || !sessionId) {
                return res.status(400).json({
                    success: false,
                    message: 'studentId, classId, subjectId, termId, and sessionId are required.'
                });
            }

            // Validate ObjectIds
            const ids = { studentId, classId, subjectId, termId, sessionId };
            for (const [name, id] of Object.entries(ids)) {
                if (!mongoose.Types.ObjectId.isValid(id)) {
                    return res.status(400).json({
                        success: false,
                        message: `Invalid ${name} format.`
                    });
                }
            }

            // Teacher assignment check
            if (req.user.role === 'teacher') {
                const assignment = await TeacherAssignment.findOne({
                    teacher_id: req.user.id,
                    class_id: classId,
                    subject_id: subjectId,
                    isActive: true
                });

                if (!assignment) {
                    return res.status(403).json({
                        success: false,
                        message: 'Access denied. You are not assigned to this class and subject.'
                    });
                }
            }

            // Verify student exists and is in the class
            const student = await Student.findOne({
                _id: studentId,
                classId,
                isDeleted: { $ne: true }
            });

            if (!student) {
                return res.status(404).json({
                    success: false,
                    message: 'Student not found or not enrolled in this class.'
                });
            }

            // Score validation helper
            const validateScore = (score, max, fieldName) => {
                if (score === undefined || score === null) return 0;
                const num = Number(score);
                if (isNaN(num)) throw new Error(`${fieldName} must be a number.`);
                if (num < 0 || num > max) throw new Error(`${fieldName} must be between 0 and ${max}.`);
                return Math.round(num * 100) / 100;
            };

            try {
                const finalTestScore = validateScore(testScore, 20, 'Test Score');
                const finalNoteScore = validateScore(noteTakingScore, 10, 'Note Taking Score');
                const finalAssignScore = validateScore(assignmentScore, 10, 'Assignment Score');
                const finalExamScore = validateScore(examScore, 60, 'Exam Score');
            } catch (validationError) {
                return res.status(400).json({
                    success: false,
                    message: validationError.message
                });
            }

            const finalTestScore = validateScore(testScore, 20, 'Test Score');
            const finalNoteScore = validateScore(noteTakingScore, 10, 'Note Taking Score');
            const finalAssignScore = validateScore(assignmentScore, 10, 'Assignment Score');
            const finalExamScore = validateScore(examScore, 60, 'Exam Score');

            const totalCA = finalTestScore + finalNoteScore + finalAssignScore;
            const totalScore = totalCA + finalExamScore;
            const { grade, remark } = await calculateGrade(totalScore);

            // Check for existing record
            const existing = await ContinuousAssessment.findOne({
                studentId,
                classId,
                subjectId,
                termId,
                sessionId
            });

            if (existing) {
                return res.status(400).json({
                    success: false,
                    message: 'Score record already exists for this student/subject/term/session. Use PUT to update instead.',
                    existingId: existing._id
                });
            }

            // Create new record
            const finalTeacherId = teacherId || req.user.id;
            const finalStatus = status || 'draft';

            const newAssessment = new ContinuousAssessment({
                studentId,
                classId,
                subjectId,
                termId,
                sessionId,
                teacherId: finalTeacherId,
                testScore: finalTestScore,
                noteTakingScore: finalNoteScore,
                assignmentScore: finalAssignScore,
                totalCA,
                examScore: finalExamScore,
                totalScore,
                grade,
                remark,
                status: finalStatus
            });

            if (finalStatus === 'approved' && req.user.role === 'admin') {
                newAssessment.approvedBy = req.user.id;
                newAssessment.approvedAt = new Date();
            }

            await newAssessment.save();

            // Populate for response
            await newAssessment.populate([
                'studentId',
                'classId',
                'subjectId',
                'termId',
                'sessionId',
                'teacherId',
                'approvedBy'
            ]);

            console.log(`[CREATE SCORE] Created score for ${student.firstName} ${student.lastName}, subject: ${newAssessment.subjectId?.name}`);

            res.status(201).json({
                success: true,
                message: 'Score record created successfully.',
                data: {
                    id: newAssessment._id,
                    student: {
                        id: newAssessment.studentId?._id,
                        name: newAssessment.studentId ? `${newAssessment.studentId.firstName} ${newAssessment.studentId.lastName}` : 'Unknown',
                        admissionNumber: newAssessment.studentId?.admissionNumber
                    },
                    class: {
                        id: newAssessment.classId?._id,
                        name: newAssessment.classId ? `${newAssessment.classId.name} ${newAssessment.classId.section || ''}`.trim() : 'N/A'
                    },
                    subject: {
                        id: newAssessment.subjectId?._id,
                        name: newAssessment.subjectId?.name || 'Unknown'
                    },
                    scores: {
                        testScore: newAssessment.testScore,
                        noteTakingScore: newAssessment.noteTakingScore,
                        assignmentScore: newAssessment.assignmentScore,
                        totalCA: newAssessment.totalCA,
                        examScore: newAssessment.examScore,
                        totalScore: newAssessment.totalScore
                    },
                    grade: newAssessment.grade,
                    remark: newAssessment.remark,
                    status: newAssessment.status,
                    updatedAt: newAssessment.updatedAt
                }
            });

        } catch (error) {
            console.error('[CREATE SCORE] Error:', error);
            if (error.code === 11000) {
                return res.status(400).json({
                    success: false,
                    message: 'Score record already exists for this combination.'
                });
            }
            res.status(500).json({
                success: false,
                message: 'Internal server error',
                error: error.message
            });
        }
    });

    // ─────────────────────────────────────────────────────────────
    // PUT - Update/Edit a student's score record
    // Endpoint: PUT /api/students-classes-scores/:assessmentId
    // Body: { testScore, noteTakingScore, assignmentScore, examScore, status }
    // ─────────────────────────────────────────────────────────────
    app.put('/api/students-classes-scores/:assessmentId', authenticateToken, async (req, res) => {
        try {
            const { assessmentId } = req.params;
            const { testScore, noteTakingScore, assignmentScore, examScore, status } = req.body;

            if (!mongoose.Types.ObjectId.isValid(assessmentId)) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid assessment ID format.'
                });
            }

            // Find the assessment
            const assessment = await ContinuousAssessment.findById(assessmentId);

            if (!assessment) {
                return res.status(404).json({
                    success: false,
                    message: 'Score record not found.'
                });
            }

            if (!assessment.isActive) {
                return res.status(400).json({
                    success: false,
                    message: 'This score record has been deactivated.'
                });
            }

            // Teacher can only edit their own assessments (unless admin)
            if (req.user.role === 'teacher') {
                if (assessment.teacherId.toString() !== req.user.id) {
                    return res.status(403).json({
                        success: false,
                        message: 'Access denied. You can only edit your own score records.'
                    });
                }

                // Teachers cannot edit approved records
                if (assessment.status === 'approved') {
                    return res.status(400).json({
                        success: false,
                        message: 'Cannot edit approved records. Contact admin for changes.'
                    });
                }

                // Verify teacher still has assignment
                const assignment = await TeacherAssignment.findOne({
                    teacher_id: req.user.id,
                    class_id: assessment.classId,
                    subject_id: assessment.subjectId,
                    isActive: true
                });

                if (!assignment) {
                    return res.status(403).json({
                        success: false,
                        message: 'Access denied. You are no longer assigned to this class and subject.'
                    });
                }
            }

            // Score validation helper
            const validateScore = (score, max, fieldName) => {
                if (score === undefined || score === null) return { valid: true, value: null };
                const num = Number(score);
                if (isNaN(num)) {
                    return { valid: false, error: `${fieldName} must be a number.` };
                }
                if (num < 0 || num > max) {
                    return { valid: false, error: `${fieldName} must be between 0 and ${max}.` };
                }
                return { valid: true, value: Math.round(num * 100) / 100 };
            };

            // Validate each score field
            const testResult = validateScore(testScore, 20, 'Test Score');
            if (!testResult.valid) return res.status(400).json({ success: false, message: testResult.error });

            const noteResult = validateScore(noteTakingScore, 10, 'Note Taking Score');
            if (!noteResult.valid) return res.status(400).json({ success: false, message: noteResult.error });

            const assignResult = validateScore(assignmentScore, 10, 'Assignment Score');
            if (!assignResult.valid) return res.status(400).json({ success: false, message: assignResult.error });

            const examResult = validateScore(examScore, 60, 'Exam Score');
            if (!examResult.valid) return res.status(400).json({ success: false, message: examResult.error });

            // Validate status if provided
            if (status !== undefined && !['draft', 'submitted', 'approved'].includes(status)) {
                return res.status(400).json({
                    success: false,
                    message: 'Status must be one of: draft, submitted, approved.'
                });
            }

            // Store old values for logging
            const oldValues = {
                testScore: assessment.testScore,
                noteTakingScore: assessment.noteTakingScore,
                assignmentScore: assessment.assignmentScore,
                examScore: assessment.examScore,
                totalScore: assessment.totalScore,
                grade: assessment.grade,
                status: assessment.status
            };

            // Update scores
            if (testResult.value !== null) assessment.testScore = testResult.value;
            if (noteResult.value !== null) assessment.noteTakingScore = noteResult.value;
            if (assignResult.value !== null) assessment.assignmentScore = assignResult.value;
            if (examResult.value !== null) assessment.examScore = examResult.value;

            // Recalculate totals
            assessment.totalCA = (assessment.testScore || 0) + (assessment.noteTakingScore || 0) + (assessment.assignmentScore || 0);
            assessment.totalScore = assessment.totalCA + (assessment.examScore || 0);

            // Recalculate grade
            const { grade, remark } = await calculateGrade(assessment.totalScore);
            assessment.grade = grade;
            assessment.remark = remark;

            // Handle status changes
            if (status === 'approved' && req.user.role === 'admin') {
                assessment.status = 'approved';
                assessment.approvedBy = req.user.id;
                assessment.approvedAt = new Date();
            } else if (status === 'submitted') {
                assessment.status = 'submitted';
                assessment.submittedAt = new Date();
            } else if (status === 'draft') {
                assessment.status = 'draft';
                if (oldValues.status === 'approved') {
                    assessment.approvedBy = undefined;
                    assessment.approvedAt = undefined;
                }
            } else if (status && req.user.role === 'admin') {
                assessment.status = status;
            }

            await assessment.save();

            // Populate for response
            await assessment.populate([
                'studentId',
                'classId',
                'subjectId',
                'termId',
                'sessionId',
                'teacherId',
                'approvedBy'
            ]);

            console.log(`[UPDATE SCORE] Updated ${assessmentId}:`);
            console.log(`  Student: ${assessment.studentId?.firstName} ${assessment.studentId?.lastName}`);
            console.log(`  Subject: ${assessment.subjectId?.name}`);
            console.log(`  OLD: Total=${oldValues.totalScore}, Grade=${oldValues.grade}`);
            console.log(`  NEW: Total=${assessment.totalScore}, Grade=${assessment.grade}`);

            res.json({
                success: true,
                message: 'Score record updated successfully.',
                data: {
                    id: assessment._id,
                    student: {
                        id: assessment.studentId?._id,
                        name: assessment.studentId ? `${assessment.studentId.firstName} ${assessment.studentId.lastName}` : 'Unknown',
                        admissionNumber: assessment.studentId?.admissionNumber
                    },
                    class: {
                        id: assessment.classId?._id,
                        name: assessment.classId ? `${assessment.classId.name} ${assessment.classId.section || ''}`.trim() : 'N/A'
                    },
                    subject: {
                        id: assessment.subjectId?._id,
                        name: assessment.subjectId?.name || 'Unknown'
                    },
                    scores: {
                        testScore: assessment.testScore,
                        noteTakingScore: assessment.noteTakingScore,
                        assignmentScore: assessment.assignmentScore,
                        totalCA: assessment.totalCA,
                        examScore: assessment.examScore,
                        totalScore: assessment.totalScore
                    },
                    grade: assessment.grade,
                    remark: assessment.remark,
                    status: assessment.status,
                    approvedBy: assessment.approvedBy?.name || null,
                    approvedAt: assessment.approvedAt,
                    updatedAt: assessment.updatedAt
                },
                changes: {
                    oldValues,
                    newValues: {
                        totalScore: assessment.totalScore,
                        grade: assessment.grade,
                        status: assessment.status
                    }
                }
            });

        } catch (error) {
            console.error('[UPDATE SCORE] Error:', error);
            res.status(500).json({
                success: false,
                message: 'Internal server error',
                error: error.message
            });
        }
    });

    // ─────────────────────────────────────────────────────────────
    // DELETE - Delete a student's score record
    // Endpoint: DELETE /api/students-classes-scores/:assessmentId
    // ─────────────────────────────────────────────────────────────
    app.delete('/api/students-classes-scores/:assessmentId', authenticateToken, async (req, res) => {
        try {
            const { assessmentId } = req.params;

            if (!mongoose.Types.ObjectId.isValid(assessmentId)) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid assessment ID format.'
                });
            }

            // Find the assessment
            const assessment = await ContinuousAssessment.findById(assessmentId)
                .populate('studentId', 'firstName lastName admissionNumber')
                .populate('subjectId', 'name');

            if (!assessment) {
                return res.status(404).json({
                    success: false,
                    message: 'Score record not found.'
                });
            }

            const studentName = assessment.studentId
                ? `${assessment.studentId.firstName} ${assessment.studentId.lastName}`
                : 'Unknown';
            const subjectName = assessment.subjectId?.name || 'Unknown';

            // Teacher can only delete their own assessments
            if (req.user.role === 'teacher') {
                if (assessment.teacherId.toString() !== req.user.id) {
                    return res.status(403).json({
                        success: false,
                        message: 'Access denied. You can only delete your own score records.'
                    });
                }

                // Teachers cannot delete approved records
                if (assessment.status === 'approved') {
                    return res.status(400).json({
                        success: false,
                        message: 'Cannot delete approved records. Contact admin for deletion.'
                    });
                }
            }

            // Admin can force delete approved records - soft delete
            if (assessment.status === 'approved' && req.user.role === 'admin') {
                assessment.isActive = false;
                await assessment.save();
                console.log(`[DELETE SCORE] Soft-deleted approved record for ${studentName}, subject: ${subjectName}`);
                
                return res.json({
                    success: true,
                    message: `Score record soft-deleted for ${studentName} (${subjectName}).`,
                    data: {
                        id: assessmentId,
                        studentName,
                        subjectName,
                        softDeleted: true
                    }
                });
            }

            // Regular delete for non-approved records
            await ContinuousAssessment.findByIdAndDelete(assessmentId);

            console.log(`[DELETE SCORE] Permanently deleted record for ${studentName}, subject: ${subjectName}`);

            res.json({
                success: true,
                message: `Score record deleted for ${studentName} (${subjectName}).`,
                data: {
                    id: assessmentId,
                    studentName,
                    subjectName,
                    softDeleted: false
                }
            });

        } catch (error) {
            console.error('[DELETE SCORE] Error:', error);
            res.status(500).json({
                success: false,
                message: 'Internal server error',
                error: error.message
            });
        }
    });

    // ─────────────────────────────────────────────────────────────
    // PATCH - Bulk update scores for multiple students
    // Endpoint: PATCH /api/students-classes-scores/bulk
    // Body: { 
    //   termId, sessionId, classId, subjectId,
    //   updates: [
    //     { studentId, testScore?, noteTakingScore?, assignmentScore?, examScore?, status? },
    //     ...
    //   ],
    //   approveAfterUpdate?: boolean
    // }
    // ─────────────────────────────────────────────────────────────
    app.patch('/api/students-classes-scores/bulk', authenticateToken, async (req, res) => {
        try {
            const { termId, sessionId, classId, subjectId, updates, approveAfterUpdate } = req.body;

            if (!['admin', 'teacher'].includes(req.user.role)) {
                return res.status(403).json({
                    success: false,
                    message: 'Access denied.'
                });
            }

            if (!termId || !sessionId || !subjectId || !updates || !Array.isArray(updates)) {
                return res.status(400).json({
                    success: false,
                    message: 'termId, sessionId, subjectId, and updates array are required.'
                });
            }

            if (updates.length === 0) {
                return res.status(400).json({
                    success: false,
                    message: 'updates array cannot be empty.'
                });
            }

            if (updates.length > 200) {
                return res.status(400).json({
                    success: false,
                    message: 'Maximum 200 updates per request.'
                });
            }

            // Teacher assignment check
            if (req.user.role === 'teacher') {
                const assignment = await TeacherAssignment.findOne({
                    teacher_id: req.user.id,
                    class_id: classId,
                    subject_id: subjectId,
                    isActive: true
                });

                if (!assignment) {
                    return res.status(403).json({
                        success: false,
                        message: 'Access denied. You are not assigned to this class and subject.'
                    });
                }
            }

            // Score validation helper
            const validateScore = (score, max) => {
                if (score === undefined || score === null) return null;
                const num = Number(score);
                if (isNaN(num) || num < 0 || num > max) return undefined;
                return Math.round(num * 100) / 100;
            };

            const results = [];
            const errors = [];
            let created = 0;
            let updated = 0;
            let failed = 0;

            for (let i = 0; i < updates.length; i++) {
                const update = updates[i];

                if (!update.studentId) {
                    errors.push({ index: i, message: 'studentId is required.' });
                    failed++;
                    continue;
                }

                if (!mongoose.Types.ObjectId.isValid(update.studentId)) {
                    errors.push({ index: i, studentId: update.studentId, message: 'Invalid studentId format.' });
                    failed++;
                    continue;
                }

                // Validate scores
                const testScore = validateScore(update.testScore, 20);
                const noteScore = validateScore(update.noteTakingScore, 10);
                const assignScore = validateScore(update.assignmentScore, 10);
                const examScore = validateScore(update.examScore, 60);

                if (update.testScore !== undefined && testScore === undefined) {
                    errors.push({ index: i, studentId: update.studentId, message: 'testScore must be between 0 and 20.' });
                    failed++;
                    continue;
                }
                if (update.noteTakingScore !== undefined && noteScore === undefined) {
                    errors.push({ index: i, studentId: update.studentId, message: 'noteTakingScore must be between 0 and 10.' });
                    failed++;
                    continue;
                }
                if (update.assignmentScore !== undefined && assignScore === undefined) {
                    errors.push({ index: i, studentId: update.studentId, message: 'assignmentScore must be between 0 and 10.' });
                    failed++;
                    continue;
                }
                if (update.examScore !== undefined && examScore === undefined) {
                    errors.push({ index: i, studentId: update.studentId, message: 'examScore must be between 0 and 60.' });
                    failed++;
                    continue;
                }

                try {
                    const studentClassId = classId || (await Student.findById(update.studentId).select('classId')).classId;

                    if (!studentClassId) {
                        errors.push({ index: i, studentId: update.studentId, message: 'Student not assigned to a class.' });
                        failed++;
                        continue;
                    }

                    const existing = await ContinuousAssessment.findOne({
                        studentId: update.studentId,
                        classId: studentClassId,
                        subjectId,
                        termId,
                        sessionId
                    });

                    const finalTestScore = testScore !== null ? testScore : (existing?.testScore || 0);
                    const finalNoteScore = noteScore !== null ? noteScore : (existing?.noteTakingScore || 0);
                    const finalAssignScore = assignScore !== null ? assignScore : (existing?.assignmentScore || 0);
                    const finalExamScore = examScore !== null ? examScore : (existing?.examScore || 0);

                    const totalCA = finalTestScore + finalNoteScore + finalAssignScore;
                    const totalScore = totalCA + finalExamScore;
                    const { grade, remark } = await calculateGrade(totalScore);
                    const finalStatus = update.status || (existing?.status || 'draft');

                    if (existing) {
                        // Teachers cannot update approved records
                        if (req.user.role === 'teacher' && existing.status === 'approved') {
                            errors.push({ index: i, studentId: update.studentId, message: 'Cannot update approved record.' });
                            failed++;
                            continue;
                        }

                        existing.testScore = finalTestScore;
                        existing.noteTakingScore = finalNoteScore;
                        existing.assignmentScore = finalAssignScore;
                        existing.totalCA = totalCA;
                        existing.examScore = finalExamScore;
                        existing.totalScore = totalScore;
                        existing.grade = grade;
                        existing.remark = remark;
                        existing.status = finalStatus;

                        if ((approveAfterUpdate || finalStatus === 'approved') && req.user.role === 'admin') {
                            existing.status = 'approved';
                            existing.approvedBy = req.user.id;
                            existing.approvedAt = new Date();
                        }

                        await existing.save();
                        updated++;
                        results.push({ studentId: update.studentId, action: 'updated', totalScore, grade });
                    } else {
                        const newAssessment = new ContinuousAssessment({
                            studentId: update.studentId,
                            classId: studentClassId,
                            subjectId,
                            termId,
                            sessionId,
                            teacherId: req.user.id,
                            testScore: finalTestScore,
                            noteTakingScore: finalNoteScore,
                            assignmentScore: finalAssignScore,
                            totalCA,
                            examScore: finalExamScore,
                            totalScore,
                            grade,
                            remark,
                            status: approveAfterUpdate && req.user.role === 'admin' ? 'approved' : finalStatus
                        });

                        if (approveAfterUpdate && req.user.role === 'admin') {
                            newAssessment.approvedBy = req.user.id;
                            newAssessment.approvedAt = new Date();
                        }

                        await newAssessment.save();
                        created++;
                        results.push({ studentId: update.studentId, action: 'created', totalScore, grade });
                    }

                } catch (err) {
                    errors.push({ index: i, studentId: update.studentId, message: err.message });
                    failed++;
                }
            }

            console.log(`[BULK UPDATE] Created: ${created}, Updated: ${updated}, Failed: ${failed}`);

            res.json({
                success: true,
                message: `Bulk update completed. Created: ${created}, Updated: ${updated}, Failed: ${failed}.`,
                data: {
                    summary: { created, updated, failed, total: updates.length },
                    results,
                    errors: errors.length > 0 ? errors : undefined
                }
            });

        } catch (error) {
            console.error('[BULK UPDATE] Error:', error);
            res.status(500).json({
                success: false,
                message: 'Internal server error',
                error: error.message
            });
        }
    });

    // ─────────────────────────────────────────────────────────────
    // DELETE - Bulk delete score records
    // Endpoint: DELETE /api/students-classes-scores/bulk
    // Body: { assessmentIds: [...], force?: boolean }
    // ─────────────────────────────────────────────────────────────
    app.delete('/api/students-classes-scores/bulk', authenticateToken, async (req, res) => {
        try {
            const { assessmentIds, force } = req.body;

            if (!['admin', 'teacher'].includes(req.user.role)) {
                return res.status(403).json({
                    success: false,
                    message: 'Access denied.'
                });
            }

            if (!assessmentIds || !Array.isArray(assessmentIds) || assessmentIds.length === 0) {
                return res.status(400).json({
                    success: false,
                    message: 'assessmentIds array is required and must not be empty.'
                });
            }

            // Validate IDs
            const validIds = assessmentIds.filter(id => mongoose.Types.ObjectId.isValid(id));

            if (validIds.length === 0) {
                return res.status(400).json({
                    success: false,
                    message: 'No valid assessment IDs provided.'
                });
            }

            // Teachers can only delete their own non-approved records
            let query = { _id: { $in: validIds }, isActive: true };

            if (req.user.role === 'teacher') {
                query.teacherId = req.user.id;
                query.status = { $ne: 'approved' };
            }

            // Admin force delete can include approved records (soft delete)
            let deleted = 0;
            let softDeleted = 0;
            let notFound = validIds.length;

            if (force && req.user.role === 'admin') {
                // Find approved records for soft delete
                const approvedRecords = await ContinuousAssessment.find({
                    _id: { $in: validIds },
                    status: 'approved',
                    isActive: true
                });

                if (approvedRecords.length > 0) {
                    const approvedIds = approvedRecords.map(r => r._id);
                    const softDeleteResult = await ContinuousAssessment.updateMany(
                        { _id: { $in: approvedIds } },
                        { $set: { isActive: false } }
                    );
                    softDeleted = softDeleteResult.modifiedCount;
                }
            }

            // Delete non-approved records permanently
            const deleteResult = await ContinuousAssessment.deleteMany(query);
            deleted = deleteResult.deletedCount;

            notFound = validIds.length - deleted - softDeleted;

            console.log(`[BULK DELETE] Deleted: ${deleted}, Soft-deleted: ${softDeleted}, Not found: ${notFound}`);

            res.json({
                success: true,
                message: `Bulk delete completed.`,
                data: {
                    summary: {
                        requested: assessmentIds.length,
                        validIds: validIds.length,
                        deleted,
                        softDeleted,
                        notFound
                    }
                }
            });

        } catch (error) {
            console.error('[BULK DELETE] Error:', error);
            res.status(500).json({
                success: false,
                message: 'Internal server error',
                error: error.message
            });
        }
    });

    // ─────────────────────────────────────────────────────────────
    // GET - Get student's score summary by class
    // Endpoint: GET /api/students-classes-scores/summary/:classId
    // Query: termId, sessionId, subjectId
    // ─────────────────────────────────────────────────────────────
    app.get('/api/students-classes-scores/summary/:classId', authenticateToken, async (req, res) => {
        try {
            const { classId } = req.params;
            const { termId, sessionId, subjectId } = req.query;

            if (!['admin', 'teacher'].includes(req.user.role)) {
                return res.status(403).json({
                    success: false,
                    message: 'Access denied.'
                });
            }

            if (!mongoose.Types.ObjectId.isValid(classId)) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid class ID format.'
                });
            }

            // Resolve term/session
            const resolved = await resolveTermAndSession(termId, sessionId);

            // Build query
            const query = {
                classId: new mongoose.Types.ObjectId(classId),
                isActive: true
            };

            if (resolved.termId) query.termId = resolved.termId;
            if (resolved.sessionId) query.sessionId = resolved.sessionId;
            if (subjectId) query.subjectId = subjectId;

            // Get all assessments for the class
            const assessments = await ContinuousAssessment.find(query)
                .populate('studentId', 'firstName lastName admissionNumber')
                .populate('subjectId', 'name code');

            // Group by student
            const studentSummaries = {};

            assessments.forEach(a => {
                const studentId = a.studentId?._id?.toString();
                if (!studentId) return;

                if (!studentSummaries[studentId]) {
                    studentSummaries[studentId] = {
                        studentId: a.studentId._id,
                        firstName: a.studentId?.firstName,
                        lastName: a.studentId?.lastName,
                        admissionNumber: a.studentId?.admissionNumber,
                        subjects: [],
                        totalScore: 0,
                        subjectCount: 0,
                        subjectsWithScores: 0
                    };
                }

                const summary = studentSummaries[studentId];
                summary.subjects.push({
                    subjectId: a.subjectId?._id,
                    subjectName: a.subjectId?.name || 'Unknown',
                    subjectCode: a.subjectId?.code || '',
                    testScore: a.testScore || 0,
                    noteTakingScore: a.noteTakingScore || 0,
                    assignmentScore: a.assignmentScore || 0,
                    totalCA: a.totalCA || 0,
                    examScore: a.examScore || 0,
                    totalScore: a.totalScore || 0,
                    grade: a.grade || '',
                    status: a.status
                });

                if (a.totalScore > 0) {
                    summary.totalScore += a.totalScore;
                    summary.subjectCount++;
                    summary.subjectsWithScores++;
                }
            });

            // Calculate averages and positions
            const students = Object.values(studentSummaries).map(s => ({
                ...s,
                averageScore: s.subjectCount > 0 ? Math.round((s.totalScore / s.subjectCount) * 100) / 100 : 0
            }));

            // Sort by average for position
            students.sort((a, b) => b.averageScore - a.averageScore);
            students.forEach((student, index) => {
                student.position = index + 1;
            });

            // Class statistics
            const scoredStudents = students.filter(s => s.subjectCount > 0);
            const classAverage = scoredStudents.length > 0
                ? Math.round((scoredStudents.reduce((sum, s) => sum + s.averageScore, 0) / scoredStudents.length) * 100) / 100
                : 0;

            // Get class info
            const classInfo = await Class.findById(classId).select('name level section');

            res.json({
                success: true,
                data: {
                    class: classInfo ? {
                        id: classInfo._id,
                        name: classInfo.name,
                        level: classInfo.level,
                        section: classInfo.section,
                        fullName: `${classInfo.name} ${classInfo.section || ''}`.trim()
                    } : null,
                    term: {
                        id: resolved.termId,
                        name: resolved.termName
                    },
                    session: {
                        id: resolved.sessionId,
                        name: resolved.sessionName
                    },
                    students,
                    classStatistics: {
                        totalStudents: students.length,
                        studentsWithScores: scoredStudents.length,
                        studentsWithoutScores: students.length - scoredStudents.length,
                        classAverage,
                        highestAverage: scoredStudents.length > 0 ? scoredStudents[0].averageScore : 0,
                        lowestAverage: scoredStudents.length > 0 ? scoredStudents[scoredStudents.length - 1].averageScore : 0
                    }
                }
            });

        } catch (error) {
            console.error('[SCORE SUMMARY] Error:', error);
            res.status(500).json({
                success: false,
                message: 'Internal server error',
                error: error.message
            });
        }
    });

    // ===================================================================
// *** CLASS TEACHER BROADSHEET - Complete View ***
// ===================================================================
// This endpoint allows class teachers to view the FULL broadsheet
// of their assigned class with ALL subjects (not just their assigned subjects)
// Endpoint: GET /class-teacher/broadsheet/:classId
// Query: termId, sessionId, includeSubjectTeachers (boolean)
// ===================================================================

// ===================================================================
// *** CLASS TEACHER BROADSHEET (Class.teacherId Verification) ***
// Same pattern as /class-teacher-comments - verifies via Class.teacherId
// ===================================================================

// GET - Get all classes where teacher is the ASSIGNED class teacher
// Endpoint: GET /class-teacher/broadsheet
// Query: termId, sessionId
app.get('/class-teacher/broadsheet/:classId', authenticateToken, async (req, res) => {
    try {
        // ========== 1. AUTHORIZATION ==========
        if (req.user.role !== 'teacher') {
            return res.status(403).json({
                success: false,
                message: 'Access denied. Teacher role required.'
            });
        }

        const { classId } = req.params;
        const { termId, sessionId } = req.query;

        if (!mongoose.Types.ObjectId.isValid(classId)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid class ID format.'
            });
        }

        // ========== 2. VERIFY CLASS TEACHER ASSIGNMENT ==========
        const classData = await Class.findById(classId)
            .populate('teacherId', 'firstName lastName')
            .populate('subjects', 'name code');

        if (!classData) {
            return res.status(404).json({
                success: false,
                message: 'Class not found.'
            });
        }

        const isClassTeacher = classData.teacherId && 
            classData.teacherId._id.toString() === req.user.id;

        if (!isClassTeacher) {
            return res.status(403).json({
                success: false,
                message: 'Access denied. You are not the assigned class teacher for this class.'
            });
        }

        // ========== 3. RESOLVE TERM/SESSION ==========
        const resolved = await resolveTermAndSession(termId, sessionId);

        if (!resolved.termId || !resolved.sessionId) {
            return res.status(400).json({
                success: false,
                message: 'No valid term or session found.'
            });
        }

        // ========== 4. GET SUBJECTS ==========
        const classSubjects = classData.subjects || [];
        const populatedSubjects = await Subject.find({
            _id: { $in: classSubjects }
        }).select('name code classLevel').sort({ name: 1 });

        if (populatedSubjects.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'No subjects assigned to this class.'
            });
        }

        const subjectIds = populatedSubjects.map(s => s._id);

        // ========== 5. GET STUDENTS ==========
        const students = await Student.find({
            classId: classId,
            isDeleted: { $ne: true }
        })
            .select('firstName lastName admissionNumber gender')
            .sort({ lastName: 1, firstName: 1 });

        if (students.length === 0) {
            return res.json({
                success: true,
                data: {
                    classInfo: null,
                    termInfo: null,
                    sessionInfo: null,
                    subjects: [],
                    students: [],
                    statistics: null,
                    subjectStats: null
                },
                message: 'No students found in this class.'
            });
        }

        const studentIds = students.map(s => s._id);

        // ========== 6. GET ALL APPROVED ASSESSMENTS (ROBUST VERSION) ==========
        
        // Helper function to get field value with fallback
        const getField = (doc, camelCase, snakeCase) => {
            if (doc[camelCase] !== undefined) return doc[camelCase];
            if (doc[snakeCase] !== undefined) return doc[snakeCase];
            return undefined;
        };

        // Try multiple query patterns
        let assessments = await ContinuousAssessment.find({
            studentId: { $in: studentIds },
            classId: classId,
            subjectId: { $in: subjectIds },
            termId: resolved.termId,
            sessionId: resolved.sessionId,
            status: 'approved',
            isActive: true
        });

        // Fallback 1: snake_case fields
        if (assessments.length === 0) {
            assessments = await ContinuousAssessment.find({
                student_id: { $in: studentIds },
                class_id: classId,
                subject_id: { $in: subjectIds },
                term_id: resolved.termId,
                session_id: resolved.sessionId,
                status: 'approved',
                is_active: true
            });
        }

        // Fallback 2: without isActive
        if (assessments.length === 0) {
            assessments = await ContinuousAssessment.find({
                studentId: { $in: studentIds },
                classId: classId,
                subjectId: { $in: subjectIds },
                termId: resolved.termId,
                sessionId: resolved.sessionId,
                status: 'approved'
            });
        }

        // Fallback 3: snake_case without is_active
        if (assessments.length === 0) {
            assessments = await ContinuousAssessment.find({
                student_id: { $in: studentIds },
                class_id: classId,
                subject_id: { $in: subjectIds },
                term_id: resolved.termId,
                session_id: resolved.sessionId,
                status: 'approved'
            });
        }

        console.log(`[BROADSHEET] Found ${assessments.length} assessments for class ${classData.name}`);

        // Build assessment map with normalized IDs
        const assessmentMap = {};
        assessments.forEach(a => {
            const sid = getField(a, 'studentId', 'student_id')?.toString();
            const subjId = getField(a, 'subjectId', 'subject_id')?.toString();
            if (sid && subjId) {
                assessmentMap[`${sid}::${subjId}`] = a;
            }
        });

        // ========== 7. GET CLASS TEACHER COMMENTS ==========
        const classTeacherComments = await ClassTeacherComment.find({
            class_id: classId,
            term: resolved.termName,
            session: resolved.sessionName,
            isActive: true
        });

        const commentMap = {};
        classTeacherComments.forEach(c => {
            commentMap[c.student_id.toString()] = c.comment;
        });

        // ========== 8. GET ATTENDANCE ==========
        let schoolOpenDays = 0;
        try {
            const openDaysRecord = await SchoolOpenDays.findOne({
                term_id: resolved.termId,
                session_id: resolved.sessionId
            });
            if (openDaysRecord) {
                schoolOpenDays = openDaysRecord.times_open || 0;
            }
        } catch (err) {
            // Silent fail
        }

        const attendanceRecords = await Attendance.find({
            class_id: classId,
            term: resolved.termName,
            session: resolved.sessionName,
            isActive: true
        });

        const attendanceMap = {};
        attendanceRecords.forEach(att => {
            attendanceMap[att.student_id.toString()] = att.times_present || 0;
        });

        // ========== 9. BUILD BROADSHEET DATA ==========
        const broadsheetStudents = [];
        let allTotals = [];
        const gradeDistribution = { A: 0, B: 0, C: 0, D: 0, E: 0, F: 0 };

        students.forEach(student => {
            const scores = {};
            let studentTotal = 0;
            let subjectsWithScores = 0;

            populatedSubjects.forEach(subject => {
                const key = `${student._id.toString()}::${subject._id.toString()}`;
                const assessment = assessmentMap[key];

                if (assessment) {
                    // Extract scores with field name fallbacks
                    const testScore = getField(assessment, 'testScore', 'test_score') || 0;
                    const noteTakingScore = getField(assessment, 'noteTakingScore', 'note_taking_score') || 0;
                    const assignmentScore = getField(assessment, 'assignmentScore', 'assignment_score') || 0;
                    const totalCA = getField(assessment, 'totalCA', 'total_ca') || 0;
                    const examScore = getField(assessment, 'examScore', 'exam_score') || 0;
                    const totalScore = getField(assessment, 'totalScore', 'total_score') || 0;
                    const grade = assessment.grade || '';
                    const remark = assessment.remark || '';

                    scores[subject._id.toString()] = {
                        testScore,
                        noteTakingScore,
                        assignmentScore,
                        totalCA,
                        examScore,
                        totalScore,
                        grade,
                        remark
                    };

                    studentTotal += totalScore;
                    subjectsWithScores++;

                    const gradeKey = grade.toUpperCase();
                    if (gradeDistribution.hasOwnProperty(gradeKey)) {
                        gradeDistribution[gradeKey]++;
                    }
                } else {
                    scores[subject._id.toString()] = null;
                }
            });

            const averageScore = subjectsWithScores > 0
                ? Math.round((studentTotal / subjectsWithScores) * 100) / 100
                : 0;

            const timesPresent = attendanceMap[student._id.toString()] || 0;
            const attendancePercentage = schoolOpenDays > 0
                ? Math.round((timesPresent / schoolOpenDays) * 100)
                : 0;

            const classTeacherComment = commentMap[student._id.toString()] || '';

            broadsheetStudents.push({
                studentId: student._id,
                studentName: `${student.lastName} ${student.firstName}`,
                firstName: student.firstName,
                lastName: student.lastName,
                admissionNumber: student.admissionNumber,
                gender: student.gender,
                scores: scores,
                totalScore: studentTotal,
                averageScore: averageScore,
                subjectsWithScores: subjectsWithScores,
                subjectsWithoutScores: populatedSubjects.length - subjectsWithScores,
                totalSubjects: populatedSubjects.length,
                attendance: {
                    timesPresent,
                    timesOpen: schoolOpenDays,
                    percentage: attendancePercentage
                },
                classTeacherComment: classTeacherComment
            });

            if (subjectsWithScores > 0) {
                allTotals.push(studentTotal);
            }
        });

        // ========== 10. CALCULATE POSITIONS ==========
        const sortedByTotal = [...broadsheetStudents]
            .filter(s => s.subjectsWithScores > 0)
            .sort((a, b) => b.totalScore - a.totalScore);

        sortedByTotal.forEach((student, index) => {
            if (index > 0 && student.totalScore === sortedByTotal[index - 1].totalScore) {
                student.position = sortedByTotal[index - 1].position;
            } else {
                student.position = index + 1;
            }
        });

        const positionMap = {};
        sortedByTotal.forEach(student => {
            positionMap[student.studentId.toString()] = student.position;
        });

        broadsheetStudents.forEach(student => {
            student.position = positionMap[student.studentId.toString()] || null;
        });

        // ========== 11. CALCULATE STATISTICS ==========
        const studentsWithScores = broadsheetStudents.filter(s => s.subjectsWithScores > 0);
        const highestTotal = allTotals.length > 0 ? Math.max(...allTotals) : 0;
        const lowestTotal = allTotals.length > 0 ? Math.min(...allTotals) : 0;
        const classAverage = allTotals.length > 0
            ? Math.round((allTotals.reduce((a, b) => a + b, 0) / allTotals.length) * 100) / 100
            : 0;

        const studentsWhoPassed = broadsheetStudents.filter(s => s.averageScore >= 50).length;
        const passRate = studentsWithScores.length > 0
            ? Math.round((studentsWhoPassed / studentsWithScores.length) * 100)
            : 0;

        // ========== 12. SUBJECT STATISTICS ==========
        const subjectStats = populatedSubjects.map(subject => {
            const subjectAssessments = assessments.filter(a => {
                const aSubjId = getField(a, 'subjectId', 'subject_id')?.toString();
                return aSubjId === subject._id.toString();
            });

            if (subjectAssessments.length === 0) {
                return {
                    subjectId: subject._id,
                    subjectName: subject.name,
                    subjectCode: subject.code,
                    totalStudents: students.length,
                    assessedStudents: 0,
                    averageScore: 0,
                    highestScore: 0,
                    lowestScore: 0,
                    passCount: 0,
                    failCount: 0,
                    passRate: 0,
                    gradeDistribution: { A: 0, B: 0, C: 0, D: 0, E: 0, F: 0 }
                };
            }

            const scores = subjectAssessments.map(a => getField(a, 'totalScore', 'total_score') || 0);
            const passCount = subjectAssessments.filter(a => (getField(a, 'totalScore', 'total_score') || 0) >= 50).length;
            const failCount = subjectAssessments.length - passCount;

            const subjectGradeDist = { A: 0, B: 0, C: 0, D: 0, E: 0, F: 0 };
            subjectAssessments.forEach(a => {
                const grade = (a.grade || '').toUpperCase();
                if (subjectGradeDist.hasOwnProperty(grade)) {
                    subjectGradeDist[grade]++;
                }
            });

            return {
                subjectId: subject._id,
                subjectName: subject.name,
                subjectCode: subject.code,
                totalStudents: students.length,
                assessedStudents: subjectAssessments.length,
                averageScore: scores.length > 0 ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 100) / 100 : 0,
                highestScore: scores.length > 0 ? Math.max(...scores) : 0,
                lowestScore: scores.length > 0 ? Math.min(...scores) : 0,
                passCount,
                failCount,
                passRate: Math.round((passCount / subjectAssessments.length) * 100),
                gradeDistribution: subjectGradeDist
            };
        });

        // ========== 13. BUILD CLASS INFO ==========
        const classInfo = {
            classId: classData._id,
            className: classData.name,
            classLevel: classData.level,
            classSection: classData.section,
            classSession: classData.session,
            classFullName: `${classData.name} ${classData.section || ''}`.trim(),
            classTeacher: classData.teacherId ? {
                id: classData.teacherId._id,
                name: `${classData.teacherId.firstName} ${classData.teacherId.lastName}`,
                email: classData.teacherId.email
            } : null,
            totalSubjects: populatedSubjects.length,
            totalStudents: students.length
        };

        // ========== 14. LOG AND RESPOND ==========
        console.log(`[BROADSHEET] Class: ${classInfo.classFullName}, Students: ${students.length}, Assessments: ${assessments.length}, With Scores: ${studentsWithScores.length}`);

        res.json({
            success: true,
            data: {
                classInfo,
                termInfo: {
                    id: resolved.termId,
                    name: resolved.termName,
                    status: resolved.term?.status
                },
                sessionInfo: {
                    id: resolved.sessionId,
                    name: resolved.sessionName
                },
                subjects: populatedSubjects.map(s => ({
                    subjectId: s._id,
                    subjectName: s.name,
                    subjectCode: s.code
                })),
                subjectStats,
                students: broadsheetStudents,
                attendance: {
                    schoolOpenDays,
                    totalPresent: attendanceRecords.reduce((sum, a) => sum + (a.times_present || 0), 0)
                },
                statistics: {
                    totalStudents: students.length,
                    assessedStudents: studentsWithScores.length,
                    notAssessedStudents: students.length - studentsWithScores.length,
                    highestTotal,
                    lowestTotal,
                    classAverage,
                    passRate,
                    totalSubjects: populatedSubjects.length,
                    subjectsWithScores: subjectStats.filter(s => s.assessedStudents > 0).length,
                    commentsCount: classTeacherComments.length,
                    commentsPercentage: students.length > 0
                        ? Math.round((classTeacherComments.length / students.length) * 100)
                        : 0
                },
                gradeDistribution
            },
            meta: {
                generatedAt: new Date().toISOString()
            }
        });

    } catch (error) {
        console.error('[CLASS TEACHER BROADSHEET] Error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});


// ===================================================================
// *** END OF CLASS TEACHER BROADSHEET ***
// ===================================================================
// ===================================================================
// *** ADMIN BROADSHEET ROUTES ***
// ===================================================================

// GET - Get list of all classes with broadsheet data for dropdown
// Endpoint: GET /admin/broadsheet/classes
// Query: termId, sessionId
app.get('/admin/broadsheet/classes', authenticateToken, async (req, res) => {
    try {
        // ========== 1. AUTHORIZATION ==========
        if (req.user.role !== 'admin') {
            return res.status(403).json({
                success: false,
                message: 'Access denied. Admin role required.'
            });
        }

        const { termId, sessionId } = req.query;

        // ========== 2. RESOLVE TERM/SESSION ==========
        const resolved = await resolveTermAndSession(termId, sessionId);

        if (!resolved.termId || !resolved.sessionId) {
            return res.status(400).json({
                success: false,
                message: 'No valid term or session found.'
            });
        }

        // ========== 3. GET ALL ACTIVE CLASSES ==========
        const classes = await Class.find({
            isActive: true
        })
            .populate('subjects', 'name code')
            .populate('teacherId', 'firstName lastName')
            .sort({ level: 1, section: 1, name: 1 });

        if (classes.length === 0) {
            return res.json({
                success: true,
                data: [],
                message: 'No classes found.'
            });
        }

        const classIds = classes.map(c => c._id);

        // ========== 4. GET COUNTS IN PARALLEL ==========
        const [
            studentCounts,
            approvedAssessmentCounts,
            commentCounts
        ] = await Promise.all([
            // Student count per class
            Student.aggregate([
                { $match: { classId: { $in: classIds }, isDeleted: { $ne: true } } },
                { $group: { _id: '$classId', count: { $sum: 1 } } }
            ]),

            // Approved CA count per class
            ContinuousAssessment.aggregate([
                {
                    $match: {
                        classId: { $in: classIds },
                        termId: resolved.termId,
                        sessionId: resolved.sessionId,
                        status: 'approved',
                        isActive: true
                    }
                },
                { $group: { _id: '$classId', count: { $sum: 1 } } }
            ]),

            // Class teacher comment count per class
            ClassTeacherComment.aggregate([
                {
                    $match: {
                        class_id: { $in: classIds },
                        term: resolved.termName,
                        session: resolved.sessionName,
                        isActive: true
                    }
                },
                { $group: { _id: '$class_id', count: { $sum: 1 } } }
            ])
        ]);

        // Build lookup maps
        const studentCountMap = {};
        studentCounts.forEach(item => {
            studentCountMap[item._id.toString()] = item.count;
        });

        const assessmentCountMap = {};
        approvedAssessmentCounts.forEach(item => {
            assessmentCountMap[item._id.toString()] = item.count;
        });

        const commentCountMap = {};
        commentCounts.forEach(item => {
            commentCountMap[item._id.toString()] = item.count;
        });

        // ========== 5. BUILD CLASS LIST ==========
        const classList = classes.map(cls => {
            const classId = cls._id.toString();
            const studentCount = studentCountMap[classId] || 0;
            const assessmentCount = assessmentCountMap[classId] || 0;
            const commentCount = commentCountMap[classId] || 0;

            return {
                classId: cls._id,
                className: `${cls.name} ${cls.section || ''}`.trim(),
                classLevel: cls.level,
                classSection: cls.section,
                classSession: cls.session,
                classTeacher: cls.teacherId
                    ? `${cls.teacherId.firstName} ${cls.teacherId.lastName}`
                    : 'Not Assigned',
                subjectCount: (cls.subjects || []).length,
                studentCount,
                assessmentCount,
                commentCount,
                hasBroadsheetData: assessmentCount > 0,
                hasComments: commentCount > 0,
                completionPercentage: studentCount > 0
                    ? Math.round((commentCount / studentCount) * 100)
                    : 0
            };
        });

        // ========== 6. RESPOND ==========
        console.log(`[ADMIN BROADSHEET CLASSES] Found ${classList.length} classes for admin`);

        res.json({
            success: true,
            data: classList,
            meta: {
                termId: resolved.termId,
                termName: resolved.termName,
                sessionId: resolved.sessionId,
                sessionName: resolved.sessionName,
                totalClasses: classList.length
            }
        });

    } catch (error) {
        console.error('[ADMIN BROADSHEET CLASSES] Error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

// GET - Get detailed broadsheet for a specific class (Admin version)
// Endpoint: GET /admin/broadsheet/:classId
// Query: termId, sessionId, includeSubjectTeachers
app.get('/admin/broadsheet/:classId', authenticateToken, async (req, res) => {
    try {
        // ========== 1. AUTHORIZATION ==========
        if (req.user.role !== 'admin') {
            return res.status(403).json({
                success: false,
                message: 'Access denied. Admin role required.'
            });
        }

        const { classId } = req.params;
        const { termId, sessionId, includeSubjectTeachers } = req.query;

        if (!mongoose.Types.ObjectId.isValid(classId)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid class ID format.'
            });
        }

        // ========== 2. GET CLASS INFO ==========
        const classData = await Class.findById(classId)
            .populate('teacherId', 'firstName lastName')
            .populate('subjects', 'name code');

        if (!classData) {
            return res.status(404).json({
                success: false,
                message: 'Class not found.'
            });
        }

        // ========== 3. RESOLVE TERM/SESSION ==========
        const resolved = await resolveTermAndSession(termId, sessionId);

        if (!resolved.termId || !resolved.sessionId) {
            return res.status(400).json({
                success: false,
                message: 'No valid term or session found.'
            });
        }

        // ========== 4. GET SUBJECTS ==========
        const classSubjects = classData.subjects || [];
        const populatedSubjects = await Subject.find({
            _id: { $in: classSubjects }
        }).select('name code classLevel').sort({ name: 1 });

        if (populatedSubjects.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'No subjects assigned to this class.'
            });
        }

        const subjectIds = populatedSubjects.map(s => s._id);

        // ========== 5. GET STUDENTS ==========
        const students = await Student.find({
            classId: classId,
            isDeleted: { $ne: true }
        })
            .select('firstName lastName admissionNumber gender')
            .sort({ lastName: 1, firstName: 1 });

        if (students.length === 0) {
            return res.json({
                success: true,
                data: {
                    classInfo: null,
                    termInfo: null,
                    sessionInfo: null,
                    subjects: [],
                    students: [],
                    statistics: null
                },
                message: 'No students found in this class.'
            });
        }

        const studentIds = students.map(s => s._id);

        // ========== 6. GET ALL APPROVED ASSESSMENTS ==========
        const assessments = await ContinuousAssessment.find({
            studentId: { $in: studentIds },
            classId: classId,
            subjectId: { $in: subjectIds },
            termId: resolved.termId,
            sessionId: resolved.sessionId,
            status: 'approved',
            isActive: true
        });

        // Build assessment map
        const assessmentMap = {};
        assessments.forEach(a => {
            const key = `${a.studentId.toString()}::${a.subjectId.toString()}`;
            assessmentMap[key] = a;
        });

        // ========== 7. GET CLASS TEACHER COMMENTS ==========
        const classTeacherComments = await ClassTeacherComment.find({
            class_id: classId,
            term: resolved.termName,
            session: resolved.sessionName,
            isActive: true
        });

        const commentMap = {};
        classTeacherComments.forEach(c => {
            commentMap[c.student_id.toString()] = c.comment;
        });

        // ========== 8. GET ATTENDANCE ==========
        let schoolOpenDays = 0;
        try {
            const openDaysRecord = await SchoolOpenDays.findOne({
                term_id: resolved.termId,
                session_id: resolved.sessionId
            });
            if (openDaysRecord) {
                schoolOpenDays = openDaysRecord.times_open || 0;
            }
        } catch (err) {
            // Silent fail
        }

        const attendanceRecords = await Attendance.find({
            class_id: classId,
            term: resolved.termName,
            session: resolved.sessionName,
            isActive: true
        });

        const attendanceMap = {};
        attendanceRecords.forEach(att => {
            attendanceMap[att.student_id.toString()] = att.times_present || 0;
        });

        // ========== 9. GET TEACHER ASSIGNMENTS (Optional) ==========
        let teacherAssignments = null;

        if (includeSubjectTeachers === 'true') {
            const assignments = await TeacherAssignment.find({
                class_id: classId,
                isActive: true
            })
                .populate('teacher_id', 'firstName lastName');

            // Build a unique teacher list for this class
            const teacherMap = {};
            assignments.forEach(a => {
                if (a.teacher_id) {
                    const tid = a.teacher_id._id.toString();
                    if (!teacherMap[tid]) {
                        teacherMap[tid] = {
                            teacherId: a.teacher_id._id,
                            teacherName: `${a.teacher_id.firstName} ${a.teacher_id.lastName}`
                        };
                    }
                }
            });

            teacherAssignments = Object.values(teacherMap);
        }

        // ========== 10. BUILD BROADSHEET DATA ==========
        const broadsheetStudents = [];
        let allTotals = [];
        const gradeDistribution = { A: 0, B: 0, C: 0, D: 0, E: 0, F: 0 };

        students.forEach(student => {
            const scores = {};
            let studentTotal = 0;
            let subjectsWithScores = 0;

            populatedSubjects.forEach(subject => {
                const key = `${student._id.toString()}::${subject._id.toString()}`;
                const assessment = assessmentMap[key];

                if (assessment) {
                    scores[subject._id.toString()] = {
                        testScore: assessment.testScore || 0,
                        noteTakingScore: assessment.noteTakingScore || 0,
                        assignmentScore: assessment.assignmentScore || 0,
                        totalCA: assessment.totalCA || 0,
                        examScore: assessment.examScore || 0,
                        totalScore: assessment.totalScore || 0,
                        grade: assessment.grade || '',
                        remark: assessment.remark || ''
                    };

                    studentTotal += assessment.totalScore;
                    subjectsWithScores++;

                    const gradeKey = (assessment.grade || '').toUpperCase();
                    if (gradeDistribution.hasOwnProperty(gradeKey)) {
                        gradeDistribution[gradeKey]++;
                    }
                } else {
                    scores[subject._id.toString()] = null;
                }
            });

            const averageScore = subjectsWithScores > 0
                ? Math.round((studentTotal / subjectsWithScores) * 100) / 100
                : 0;

            const timesPresent = attendanceMap[student._id.toString()] || 0;
            const attendancePercentage = schoolOpenDays > 0
                ? Math.round((timesPresent / schoolOpenDays) * 100)
                : 0;

            const classTeacherComment = commentMap[student._id.toString()] || '';

            broadsheetStudents.push({
                studentId: student._id,
                studentName: `${student.lastName} ${student.firstName}`,
                firstName: student.firstName,
                lastName: student.lastName,
                admissionNumber: student.admissionNumber,
                gender: student.gender,
                scores: scores,
                totalScore: studentTotal,
                averageScore: averageScore,
                subjectsWithScores: subjectsWithScores,
                subjectsWithoutScores: populatedSubjects.length - subjectsWithScores,
                totalSubjects: populatedSubjects.length,
                attendance: {
                    timesPresent,
                    timesOpen: schoolOpenDays,
                    percentage: attendancePercentage
                },
                classTeacherComment: classTeacherComment
            });

            if (subjectsWithScores > 0) {
                allTotals.push(studentTotal);
            }
        });

        // ========== 11. CALCULATE POSITIONS ==========
        const sortedByTotal = [...broadsheetStudents]
            .filter(s => s.subjectsWithScores > 0)
            .sort((a, b) => b.totalScore - a.totalScore);

        sortedByTotal.forEach((student, index) => {
            if (index > 0 && student.totalScore === sortedByTotal[index - 1].totalScore) {
                student.position = sortedByTotal[index - 1].position;
            } else {
                student.position = index + 1;
            }
        });

        const positionMap = {};
        sortedByTotal.forEach(student => {
            positionMap[student.studentId.toString()] = student.position;
        });

        broadsheetStudents.forEach(student => {
            student.position = positionMap[student.studentId.toString()] || null;
        });

        // ========== 12. CALCULATE STATISTICS ==========
        const studentsWithScores = broadsheetStudents.filter(s => s.subjectsWithScores > 0);
        const highestTotal = allTotals.length > 0 ? Math.max(...allTotals) : 0;
        const lowestTotal = allTotals.length > 0 ? Math.min(...allTotals) : 0;
        const classAverage = allTotals.length > 0
            ? Math.round((allTotals.reduce((a, b) => a + b, 0) / allTotals.length) * 100) / 100
            : 0;

        const studentsWhoPassed = broadsheetStudents.filter(s => s.averageScore >= 50).length;
        const passRate = studentsWithScores.length > 0
            ? Math.round((studentsWhoPassed / studentsWithScores.length) * 100)
            : 0;

        // Subject statistics
        const subjectStats = populatedSubjects.map(subject => {
            const subjectAssessments = assessments.filter(a =>
                a.subjectId && a.subjectId.toString() === subject._id.toString()
            );

            if (subjectAssessments.length === 0) {
                return {
                    subjectId: subject._id,
                    subjectName: subject.name,
                    subjectCode: subject.code,
                    totalStudents: students.length,
                    assessedStudents: 0,
                    averageScore: 0,
                    highestScore: 0,
                    lowestScore: 0,
                    passCount: 0,
                    failCount: 0,
                    passRate: 0,
                    gradeDistribution: { A: 0, B: 0, C: 0, D: 0, E: 0, F: 0 }
                };
            }

            const scores = subjectAssessments.map(a => a.totalScore || 0);
            const passCount = subjectAssessments.filter(a => (a.totalScore || 0) >= 50).length;
            const failCount = subjectAssessments.length - passCount;

            const subjectGradeDist = { A: 0, B: 0, C: 0, D: 0, E: 0, F: 0 };
            subjectAssessments.forEach(a => {
                const grade = (a.grade || '').toUpperCase();
                if (subjectGradeDist.hasOwnProperty(grade)) {
                    subjectGradeDist[grade]++;
                }
            });

            return {
                subjectId: subject._id,
                subjectName: subject.name,
                subjectCode: subject.code,
                totalStudents: students.length,
                assessedStudents: subjectAssessments.length,
                notAssessedStudents: students.length - subjectAssessments.length,
                averageScore: scores.length > 0 ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 100) / 100 : 0,
                highestScore: scores.length > 0 ? Math.max(...scores) : 0,
                lowestScore: scores.length > 0 ? Math.min(...scores) : 0,
                passCount,
                failCount,
                passRate: Math.round((passCount / subjectAssessments.length) * 100),
                gradeDistribution: subjectGradeDist
            };
        });

        // ========== 13. BUILD CLASS INFO ==========
        const classInfo = {
            classId: classData._id,
            className: classData.name,
            classLevel: classData.level,
            classSection: classData.section,
            classSession: classData.session,
            classFullName: `${classData.name} ${classData.section || ''}`.trim(),
            classTeacher: classData.teacherId ? {
                id: classData.teacherId._id,
                name: `${classData.teacherId.firstName} ${classData.teacherId.lastName}`,
                email: classData.teacherId.email
            } : null,
            totalSubjects: populatedSubjects.length,
            totalStudents: students.length
        };

        // ========== 14. BUILD RESPONSE ==========
        console.log(`[ADMIN BROADSHEET] Class: ${classInfo.classFullName}, Students: ${students.length}, Assessments: ${assessments.length}, With Scores: ${studentsWithScores.length}`);

        res.json({
            success: true,
            data: {
                classInfo,
                termInfo: {
                    id: resolved.termId,
                    name: resolved.termName,
                    status: resolved.term ? resolved.term.status : null
                },
                sessionInfo: {
                    id: resolved.sessionId,
                    name: resolved.sessionName
                },
                subjects: populatedSubjects.map(s => ({
                    subjectId: s._id,
                    subjectName: s.name,
                    subjectCode: s.code
                })),
                subjectStats,
                students: broadsheetStudents,
                attendance: {
                    schoolOpenDays,
                    totalPresent: attendanceRecords.reduce((sum, a) => sum + (a.times_present || 0), 0)
                },
                statistics: {
                    totalStudents: students.length,
                    assessedStudents: studentsWithScores.length,
                    notAssessedStudents: students.length - studentsWithScores.length,
                    highestTotal,
                    lowestTotal,
                    classAverage,
                    passRate,
                    totalSubjects: populatedSubjects.length,
                    subjectsWithScores: subjectStats.filter(s => s.assessedStudents > 0).length,
                    commentsCount: classTeacherComments.length,
                    commentsPercentage: students.length > 0
                        ? Math.round((classTeacherComments.length / students.length) * 100)
                        : 0
                },
                gradeDistribution,
                teacherAssignments: teacherAssignments
            },
            meta: {
                generatedAt: new Date().toISOString()
            }
        });

    } catch (error) {
        console.error('[ADMIN BROADSHEET] Error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

// ── Global Broadsheet Stats for Admin Dashboard ──
app.get('/admin/broadsheet/global-stats', 
    authenticateToken, 
    (req, res, next) => {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Admin access only' });
        }
        next();
    }, 
    async (req, res) => {
        try {
            const { termId, sessionId } = req.query;

            // Log the incoming query for debugging
            console.log('[GLOBAL STATS] Query params:', { termId, sessionId });

            // Get active term/session if not provided
            let term = termId ? await Term.findById(termId) : await Term.findOne({ status: 'active', isActive: true });
            let session = sessionId ? await Session.findById(sessionId) : await Session.findOne({ isActive: true });

            if (!term || !session) {
                return res.status(400).json({
                    success: false,
                    message: 'No active term or session found. Please select term and session.',
                });
            }

            console.log('[GLOBAL STATS] Using:', { 
                termId: term._id, 
                termName: term.name, 
                sessionId: session._id, 
                sessionName: session.name 
            });

            // Get all approved assessments for this term/session
            const assessments = await ContinuousAssessment.find({
                termId: term._id,
                sessionId: session._id,
                status: 'approved',
                isActive: true,
            });

            console.log('[GLOBAL STATS] Found assessments:', assessments.length);

            if (assessments.length === 0) {
                // ✅ FIXED: Use isDeleted instead of status
                const totalStudents = await Student.countDocuments({ 
                    isDeleted: { $ne: true } 
                });
                
                return res.json({
                    success: true,
                    data: {
                        totalStudents,
                        assessedStudents: 0,
                        notAssessedStudents: totalStudents,
                        passed: 0,
                        failed: 0,
                        averageScore: 0,
                        passRate: 0,
                        highestTotal: 0,
                        lowestTotal: 0,
                    },
                    termInfo: { id: term._id, name: term.name },
                    sessionInfo: { id: session._id, name: session.name },
                });
            }

            // ✅ FIXED: Derive pass mark from grading system properly
            let passMark = 50; // Default fallback
            try {
                const gradingSystem = await GradingSystem.findOne({ 
                    isDefault: true, 
                    isActive: true 
                });
                
                if (gradingSystem && gradingSystem.grades && gradingSystem.grades.length > 0) {
                    // Find the F grade - pass mark is the score above F's max
                    const failGrade = gradingSystem.grades.find(g => 
                        g.grade && g.grade.toUpperCase() === 'F'
                    );
                    
                    if (failGrade) {
                        passMark = failGrade.maxScore + 1;
                        console.log('[GLOBAL STATS] Pass mark derived from grading:', passMark);
                    }
                    
                    // Alternative: find the minimum passing grade
                    const passingGrades = gradingSystem.grades.filter(g => 
                        g.grade && g.grade.toUpperCase() !== 'F' && g.minScore !== undefined
                    );
                    if (passingGrades.length > 0) {
                        passMark = Math.min(...passingGrades.map(g => g.minScore));
                        console.log('[GLOBAL STATS] Pass mark (min of passing grades):', passMark);
                    }
                }
            } catch (gradeErr) {
                console.warn('[GLOBAL STATS] Could not determine pass mark from grading system:', gradeErr.message);
            }

            // Get unique student IDs from assessments
            const studentIds = [...new Set(
                assessments
                    .map(a => a.studentId?.toString())
                    .filter(id => id) // Filter out null/undefined
            )];

            // ✅ FIXED: Count active (not deleted) students
            const totalStudents = await Student.countDocuments({ 
                isDeleted: { $ne: true } 
            });

            // Group by student to calculate per-student average
            const studentMap = new Map();

            for (const assessment of assessments) {
                const studentId = assessment.studentId?.toString();
                if (!studentId) {
                    console.warn('[GLOBAL STATS] Assessment without studentId:', assessment._id);
                    continue;
                }

                if (!studentMap.has(studentId)) {
                    studentMap.set(studentId, { 
                        totalScore: 0, 
                        subjectCount: 0,
                        studentName: `${assessment.studentId?.firstName || ''} ${assessment.studentId?.lastName || ''}`.trim(),
                    });
                }

                const entry = studentMap.get(studentId);
                entry.totalScore += assessment.totalScore || 0;
                entry.subjectCount += 1;
            }

            console.log('[GLOBAL STATS] Unique students with scores:', studentMap.size);

            // Calculate per-student average and determine pass/fail
            let passed = 0;
            let failed = 0;
            let totalAverage = 0;
            let highestTotal = 0;
            let lowestTotal = Infinity;

            for (const [studentId, data] of studentMap) {
                const avg = data.subjectCount > 0 ? data.totalScore / data.subjectCount : 0;
                totalAverage += avg;

                if (avg >= passMark) {
                    passed++;
                } else {
                    failed++;
                }

                if (avg > highestTotal) highestTotal = avg;
                if (avg < lowestTotal) lowestTotal = avg;
            }

            const totalAssessed = studentMap.size;
            const averageScore = totalAssessed > 0 ? (totalAverage / totalAssessed).toFixed(1) : 0;
            const passRate = totalAssessed > 0 ? ((passed / totalAssessed) * 100).toFixed(1) : 0;

            if (lowestTotal === Infinity) lowestTotal = 0;

            res.json({
                success: true,
                data: {
                    totalStudents,
                    assessedStudents: totalAssessed,
                    notAssessedStudents: totalStudents - totalAssessed,
                    passed,
                    failed,
                    averageScore: parseFloat(averageScore),
                    passRate: parseFloat(passRate),
                    highestTotal: Math.round(highestTotal),
                    lowestTotal: Math.round(lowestTotal),
                    // ✅ ADDED: Debug info to help troubleshoot
                    _debug: {
                        passMark,
                        totalAssessmentsFound: assessments.length,
                        uniqueStudentsInAssessments: studentMap.size,
                        termId: term._id.toString(),
                        sessionId: session._id.toString(),
                    },
                },
                termInfo: { id: term._id, name: term.name },
                sessionInfo: { id: session._id, name: session.name },
            });

        } catch (error) {
            console.error('Error fetching global broadsheet stats:', error);
            res.status(500).json({
                success: false,
                message: 'Failed to fetch global broadsheet statistics',
                error: error.message,
            });
        }
    }
);
// ===================================================================
// *** PLACE THIS BEFORE THE ERROR HANDLER ***
// ===================================================================


    // ===================================================================
    // *** END OF STUDENT CLASSES AND SCORES MANAGEMENT ***
    // ===================================================================

    // 1. Catch API 404s BEFORE express.static catches them
    app.use(['/student', '/public'], (req, res) => {
        res.status(404).json({ 
            success: false, 
            message: `API Endpoint not found` 
        });
    });



    // 2. Catch all server crashes and force JSON
    app.use((err, req, res, next) => {
        console.error('🔥 Backend Crash:', err.message);
        
        // If the request was for an API, send JSON error
        if (req.path.startsWith('/student') || req.path.startsWith('/public')) {
            return res.status(500).json({ 
                success: false, 
                message: 'Internal server error on backend.' 
            });
        }
        
        // If it's a frontend route, let express.static handle the HTML
        next(err);
    });

    // THEN your app.listen
    const PORT = process.env.PORT || 5000;
    app.listen(PORT, () => console.log(`Server running on ${PORT}`));