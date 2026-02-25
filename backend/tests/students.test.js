const request = require('supertest');
const app = require('../src/server');
const { query, closePool } = require('../src/config/database');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const config = require('../src/config/config');

describe('Student Endpoints', () => {
    let adminToken;
    let adminId;

    beforeAll(async () => {
        // Check if test admin exists, create if not
        const hash = await bcrypt.hash('TestAdmin123!', config.security.bcryptRounds);
        const result = await query(
            `INSERT INTO users (username, email, password_hash, role, is_active) 
       VALUES ('testadmin_students', 'admin_students@test.com', $1, 'admin', true) 
       ON CONFLICT (email) DO UPDATE SET password_hash = $1 
       RETURNING id`,
            [hash]
        );

        adminId = result.rows[0].id;

        // Generate token directly to bypass captcha requirements during test
        adminToken = jwt.sign(
            { userId: adminId, role: 'admin' },
            config.jwt.secret,
            { expiresIn: config.jwt.expire }
        );
    });

    afterAll(async () => {
        // Cleanup created users/students and their audit logs during this test
        if (adminId) {
            await query(`DELETE FROM audit_log WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%teststudent%')`);
            await query(`DELETE FROM students WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%teststudent%')`);
            await query(`DELETE FROM users WHERE email LIKE '%teststudent%'`);
            await query(`DELETE FROM audit_log WHERE user_id = $1`, [adminId]);
            await query(`DELETE FROM users WHERE id = $1`, [adminId]);
        }
        await closePool();
    });

    describe('GET /api/students', () => {
        test('should return a list of students', async () => {
            const response = await request(app)
                .get('/api/students')
                .set('Authorization', `Bearer ${adminToken}`);

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.data).toHaveProperty('students');
            expect(Array.isArray(response.body.data.students)).toBe(true);
            expect(response.body.data).toHaveProperty('pagination');
        });

        test('should reject unauthorized request', async () => {
            const response = await request(app)
                .get('/api/students');

            expect(response.status).toBe(401);
            expect(response.body.success).toBe(false);
        });
    });

    describe('POST /api/students', () => {
        let createdUserId;

        test('should create a new student with valid data', async () => {
            const newStudentData = {
                username: 'teststudent_1',
                email: 'teststudent_1@university.edu',
                password: 'Password123!',
                studentNumber: 'STTEST001',
                birthdate: '2000-01-01',
                enrollmentDate: '2020-09-01'
            };

            const response = await request(app)
                .post('/api/students')
                .set('Authorization', `Bearer ${adminToken}`)
                .send(newStudentData);

            expect(response.status).toBe(201);
            expect(response.body.success).toBe(true);
            expect(response.body.data.student.username).toBe(newStudentData.username);
            expect(response.body.data.student.student_number).toBe(newStudentData.studentNumber);

            createdUserId = response.body.data.student.id;
        });

        test('should reject student creation with missing required fields', async () => {
            const response = await request(app)
                .post('/api/students')
                .set('Authorization', `Bearer ${adminToken}`)
                .send({
                    username: 'incomplete_student'
                    // Missing email, password, studentNumber etc.
                });

            expect(response.status).toBe(400);
            expect(response.body.success).toBe(false);
        });
    });
});
