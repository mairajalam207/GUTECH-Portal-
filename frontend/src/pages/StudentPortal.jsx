import { useState } from 'react';
import { Link, Navigate, Route, Routes } from 'react-router-dom';
import { listStudentRecords } from '../api/studentRecords.js';
import { useSession } from '../auth/SessionProvider.jsx';
import DashboardWorkspace, { buildRecordSummaryCards } from '../components/DashboardWorkspace.jsx';
import RecordList from '../components/RecordList.jsx';
import StatusMessage from '../components/StatusMessage.jsx';
import StudentProfileCard from '../components/StudentProfileCard.jsx';
import { useStudentCourseWorkspace } from '../components/useCourseRegistration.js';
import { useRecordList } from '../components/useRecordList.js';
import { useStudentProfile } from '../components/useStudentProfile.js';
import StudentCourseRegistrationPage from './StudentCourseRegistrationPage.jsx';
import StudentProfilePage from './StudentProfilePage.jsx';

function focusRecordsSection() {
  const heading = document.getElementById('student-records-heading');
  if (heading) {
    heading.scrollIntoView({ behavior: 'smooth', block: 'start' });
    heading.focus();
  }
}

function CourseEnrollmentOverview({ courseWorkspace }) {
  const { status, registrations } = courseWorkspace;
  if (status === 'denied') return null;

  const pendingRegs = registrations.filter((reg) => reg.status === 'pending');
  const approvedRegs = registrations.filter((reg) => reg.status === 'approved');
  const enrolledCourses = approvedRegs.flatMap((reg) => reg.courses.map((course) => ({
    ...course,
    registrationId: reg.id,
    registrationSemester: reg.semester,
  })));
  const enrolledCredits = enrolledCourses.reduce((sum, course) => sum + Number(course.creditHours || 0), 0);

  return (
    <section className="panel" aria-labelledby="student-enrolled-overview-heading">
      <div className="panel__header">
        <div>
          <h2 id="student-enrolled-overview-heading" className="panel__title">
            Course registration &amp; Enrolled Courses
          </h2>
          <p className="panel__subtitle">
            {status === 'ready'
              ? `${enrolledCourses.length} enrolled ${enrolledCourses.length === 1 ? 'course' : 'courses'} (${enrolledCredits} credits) · ${pendingRegs.length} pending approval`
              : 'Track your semester course selections and approved enrollments.'}
          </p>
        </div>
        <div className="panel__controls">
          <Link className="btn-secondary profile-card__action" to="/student/courses">
            Open course registration
          </Link>
        </div>
      </div>

      {status === 'loading' && (
        <div className="panel__state">
          <StatusMessage>Loading course enrollments…</StatusMessage>
        </div>
      )}

      {status === 'error' && (
        <div className="panel__state panel__state--stack">
          <StatusMessage tone="error">Course enrollments could not be loaded right now.</StatusMessage>
          <button type="button" className="btn-secondary" onClick={courseWorkspace.reload}>
            Retry loading courses
          </button>
        </div>
      )}

      {status === 'ready' && enrolledCourses.length === 0 && (
        <div className="empty-state">
          <p className="empty-state__message">
            {pendingRegs.length > 0
              ? `You have ${pendingRegs.length} pending registration ${pendingRegs.length === 1 ? 'request' : 'requests'}. Approved courses will appear here.`
              : 'No enrolled courses yet. Select BS Computer Science courses (up to 18 credit hours per semester) to submit for approval.'}
          </p>
          <Link className="profile-card__action overview-cta" to="/student/courses">
            Select courses
          </Link>
        </div>
      )}

      {status === 'ready' && enrolledCourses.length > 0 && (
        <div className="overview-panel__body">
          <ul className="overview-course-grid" aria-label="Enrolled courses">
            {enrolledCourses.map((course) => (
              <li key={`${course.registrationId}-${course.id}`} className="overview-course-item">
                <div className="overview-course-item__top">
                  <span className="course-code">{course.code}</span>
                  <span className="status-pill status-pill--reviewed">Enrolled</span>
                </div>
                <p className="overview-course-item__title">{course.title}</p>
                <p className="overview-course-item__meta">
                  Semester {course.registrationSemester} · {course.creditHours} credit {course.creditHours === 1 ? 'hour' : 'hours'}
                  {course.isLab ? ' · Lab' : ''}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function StudentDashboardHome({ user, profileState, records, courseWorkspace, filter, setFilter }) {
  const canRead = user.capabilities.includes('student:records:read');
  const ready = records.status === 'ready';
  const items = ready ? records.records : [];
  const pendingCount = items.filter((item) => item.reviewStatus === 'pending').length;

  let bannerDescription = 'Your personal academic and enrollment records appear below as they load.';
  if (ready) {
    if (!items.length) {
      bannerDescription = 'No enrollment or academic records are currently attached to your student profile.';
    } else if (pendingCount > 0) {
      bannerDescription = `${pendingCount} ${pendingCount === 1 ? 'record is' : 'records are'} awaiting department review in your personal file.`;
    } else {
      bannerDescription = `Your ${items.length === 1 ? 'record has' : `${items.length} records have`} completed review.`;
    }
  }

  const banner = {
    title: 'Your academic record status',
    description: bannerDescription,
    ctaLabel: ready && pendingCount > 0 && filter !== 'pending'
      ? 'Show awaiting items'
      : 'Jump to records',
    onCtaClick: () => {
      if (ready && pendingCount > 0 && filter !== 'pending') {
        setFilter('pending');
      }
      focusRecordsSection();
    },
  };

  const summaryCards = buildRecordSummaryCards(records, {
    label: 'Access scope',
    value: canRead ? 'Personal' : 'Restricted',
    detail: canRead ? 'Owned records' : 'No read grant',
  });

  return (
    <DashboardWorkspace
      title="Student portal"
      user={user}
      subtitle="View your academic and enrollment records."
      topContent={(
        <StudentProfileCard
          user={user}
          profileState={profileState}
          recordsResult={records}
        />
      )}
      banner={banner}
      summaryCards={summaryCards}
      mainContent={(
        <>
          <CourseEnrollmentOverview courseWorkspace={courseWorkspace} />
          <RecordList
            result={records}
            headingId="student-records-heading"
            title="My records"
            emptyMessage="You have no records."
            showActionColumn={false}
            filter={filter}
            onFilterChange={setFilter}
          />
        </>
      )}
    />
  );
}

export default function StudentPortal() {
  const { user } = useSession();
  const canRead = user.capabilities.includes('student:records:read');
  const canRegister = user.audience === 'student' && user.capabilities.includes('student:courses:register');
  const records = useRecordList(listStudentRecords, canRead);
  const profileState = useStudentProfile(canRead && user.audience === 'student');
  const courseWorkspace = useStudentCourseWorkspace(canRegister);
  const [filter, setFilter] = useState('all');

  return (
    <Routes>
      <Route
        index
        element={(
          <StudentDashboardHome
            user={user}
            profileState={profileState}
            records={records}
            courseWorkspace={courseWorkspace}
            filter={filter}
            setFilter={setFilter}
          />
        )}
      />
      <Route
        path="courses"
        element={(
          <StudentCourseRegistrationPage
            user={user}
            courseWorkspace={courseWorkspace}
          />
        )}
      />
      <Route
        path="profile"
        element={(
          <StudentProfilePage
            user={user}
            profileState={profileState}
            recordsResult={records}
          />
        )}
      />
      <Route path="*" element={<Navigate to="/student" replace />} />
    </Routes>
  );
}
