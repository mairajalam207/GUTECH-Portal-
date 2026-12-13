const studentRead = 'student:records:read';
const studentRegister = 'student:courses:register';
const staffRead = 'staff:records:read';
const staffReview = 'staff:records:review';
const staffRegistrationsRead = 'staff:registrations:read';
const staffRegistrationsReview = 'staff:registrations:review';

export const demoRoles = [
  { code: 'student', audience: 'student', grants: [studentRead, studentRegister] },
  { code: 'teacher', audience: 'staff', grants: [staffRead, staffRegistrationsRead] },
  {
    code: 'department_staff',
    audience: 'staff',
    grants: [staffRead, staffReview, staffRegistrationsRead, staffRegistrationsReview],
  },
  { code: 'chairperson', audience: 'staff', grants: [staffRead, staffRegistrationsRead] },
  { code: 'exam_office_staff', audience: 'staff', grants: [staffRead, staffRegistrationsRead] },
  { code: 'student_affairs_staff', audience: 'staff', grants: [staffRead, staffRegistrationsRead] },
  { code: 'system_administrator', audience: 'staff', grants: [staffRead, staffRegistrationsRead] },
];

export const demoDepartments = [
  { code: 'arts', name: 'Demo Arts Department' },
  { code: 'science', name: 'Demo Science Department' },
];

function makeAccount(suffix, name, role, department, status = 'active') {
  return {
    uid: `demo-${suffix}`,
    email: `${suffix}@portal.example.test`,
    displayName: `Demo ${name}`,
    role,
    department,
    status,
  };
}

export const demoAccounts = [
  makeAccount('student-arts', 'Arts Student', 'student'),
  makeAccount('student-science', 'Science Student', 'student'),
  makeAccount('teacher', 'Teacher', 'teacher', 'arts'),
  makeAccount('department-arts', 'Arts Department Staff', 'department_staff', 'arts'),
  makeAccount('department-science', 'Science Department Staff', 'department_staff', 'science'),
  makeAccount('chairperson', 'Chairperson', 'chairperson', 'science'),
  makeAccount('exam-office', 'Exam Office Staff', 'exam_office_staff', 'science'),
  makeAccount('student-affairs', 'Student Affairs Staff', 'student_affairs_staff', 'arts'),
  makeAccount('administrator', 'System Administrator', 'system_administrator', 'science'),
  makeAccount('unassigned', 'Unassigned Teacher', 'teacher'),
  makeAccount('disabled', 'Disabled Student', 'student', undefined, 'disabled'),
  makeAccount('unlinked', 'Identity Without Portal Access'),
];

export const demoRecords = [
  { ownerUid: 'demo-student-arts', department: 'arts', summary: 'Fictional arts enrollment record' },
  { ownerUid: 'demo-student-science', department: 'science', summary: 'Fictional science enrollment record' },
];

export const demoStudentAcademicProfiles = [
  { uid: 'demo-student-arts', department: 'arts', programName: 'BS Computer Science' },
  { uid: 'demo-student-science', department: 'science', programName: 'BS Computer Science' },
  { uid: 'demo-disabled', department: 'arts', programName: 'BS Computer Science' },
];

export const demoCourseRegistrations = [
  {
    ownerUid: 'demo-student-arts',
    semester: 1,
    courseKeys: ['sem1-cs101', 'sem1-cs101l', 'sem1-ge101'],
  },
];
