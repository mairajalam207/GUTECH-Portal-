import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, Route, Routes } from 'react-router-dom';
import { listStaffRecords, reviewStaffRecord } from '../api/staffRecords.js';
import { useSession } from '../auth/SessionProvider.jsx';
import DashboardWorkspace, { buildRecordSummaryCards } from '../components/DashboardWorkspace.jsx';
import RecordList from '../components/RecordList.jsx';
import StatusMessage from '../components/StatusMessage.jsx';
import { useStaffRegistrations } from '../components/useCourseRegistration.js';
import { useRecordList } from '../components/useRecordList.js';
import StaffRegistrationsPage from './StaffRegistrationsPage.jsx';

const roleNames = {
  teacher: 'Teacher',
  department_staff: 'Department staff',
  chairperson: 'Chairperson',
  exam_office_staff: 'Exam office staff',
  student_affairs_staff: 'Student affairs staff',
  system_administrator: 'System administrator',
};

function focusRecordsSection() {
  const heading = document.getElementById('staff-records-heading');
  if (heading) {
    heading.scrollIntoView({ behavior: 'smooth', block: 'start' });
    heading.focus();
  }
}

function StaffRegistrationsOverview({ registrationsState }) {
  const { status, registrations } = registrationsState;
  if (status === 'denied') return null;

  const pendingCount = registrations.filter((reg) => reg.status === 'pending').length;
  const approvedCount = registrations.filter((reg) => reg.status === 'approved').length;

  return (
    <section className="panel" aria-labelledby="staff-reg-overview-heading">
      <div className="panel__header">
        <div>
          <h2 id="staff-reg-overview-heading" className="panel__title">Course registration approvals</h2>
          <p className="panel__subtitle">
            {status === 'ready'
              ? `${pendingCount} pending · ${approvedCount} approved across your assigned departments`
              : 'Department-scoped student course registration queue.'}
          </p>
        </div>
        <div className="panel__controls">
          <Link className="btn-secondary profile-card__action" to="/staff/registrations">
            Open course approvals
          </Link>
        </div>
      </div>

      {status === 'error' && (
        <div className="panel__state">
          <StatusMessage tone="error">Course registration summary could not be loaded right now.</StatusMessage>
        </div>
      )}

      {status === 'ready' && registrations.length === 0 && (
        <div className="empty-state">
          <p className="empty-state__message">
            There are no course registrations in your department assignments.
          </p>
        </div>
      )}

      {status === 'ready' && registrations.length > 0 && (
        <div className="overview-panel__body">
          <ul className="overview-course-grid" aria-label="Recent course registration requests">
            {registrations.slice(0, 4).map((reg) => {
              const statusClass = reg.status === 'approved'
                ? 'status-pill--reviewed'
                : reg.status === 'rejected'
                  ? 'status-pill--rejected'
                  : 'status-pill--pending';
              const statusText = reg.status === 'approved'
                ? 'Approved'
                : reg.status === 'rejected'
                  ? 'Rejected'
                  : 'Pending';
              return (
                <li key={reg.id} className="overview-course-item">
                  <div className="overview-course-item__top">
                    <span className="course-code">Semester {reg.semester} · #{reg.id}</span>
                    <span className={`status-pill ${statusClass}`}>{statusText}</span>
                  </div>
                  <p className="overview-course-item__title">{reg.student.displayName}</p>
                  <p className="overview-course-item__meta">
                    {reg.courses.length} {reg.courses.length === 1 ? 'course' : 'courses'} · {reg.totalCredits} credit hours
                  </p>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}

function StaffDashboardHome({ user, roleLabel, records, registrationsState }) {
  const { handleAccessError } = useSession();
  const reviewRequest = useRef(null);
  const [pending, setPending] = useState(false);
  const [reviewDenied, setReviewDenied] = useState(false);
  const [notice, setNotice] = useState(null);
  const [filter, setFilter] = useState('all');
  const canReview = !reviewDenied && user.capabilities.includes('staff:records:review');

  useEffect(() => () => reviewRequest.current?.abort(), []);

  async function submitReview(recordId) {
    if (!canReview || reviewRequest.current) return;
    const controller = new AbortController();
    reviewRequest.current = controller;
    setPending(true);
    setNotice({ tone: 'info', message: 'Saving review…' });
    try {
      await reviewStaffRecord(recordId, controller.signal);
      if (controller.signal.aborted) return;
      setNotice({ tone: 'success', message: 'Review saved.' });
      records.reload();
    } catch (error) {
      if (controller.signal.aborted) return;
      if (handleAccessError(error)) return;
      if (error.status === 403) setReviewDenied(true);
      const messages = {
        403: 'You no longer have permission to review records.',
        404: 'This record is no longer available in your assignments.',
        409: 'This record has already been reviewed.',
      };
      setNotice({
        tone: 'error',
        message: messages[error.status]
          || 'The review could not be confirmed. Check the record status and try again if it is still pending.',
      });
      records.reload();
    } finally {
      reviewRequest.current = null;
      if (!controller.signal.aborted) setPending(false);
    }
  }

  const ready = records.status === 'ready';
  const items = ready ? records.records : [];
  const pendingCount = items.filter((item) => item.reviewStatus === 'pending').length;

  let bannerDescription = 'Assigned department records appear below based on your role and scope.';
  if (ready) {
    if (!items.length) {
      bannerDescription = 'No records are assigned to your department scope right now.';
    } else if (pendingCount > 0 && canReview) {
      bannerDescription = `${pendingCount} ${pendingCount === 1 ? 'assigned record needs' : 'assigned records need'} review confirmation in your department queue.`;
    } else if (pendingCount > 0) {
      bannerDescription = `${pendingCount} ${pendingCount === 1 ? 'record is' : 'records are'} currently open in read-only assigned view.`;
    } else {
      bannerDescription = `All ${items.length === 1 ? 'assigned record has' : `${items.length} assigned records have`} completed review.`;
    }
  }

  const banner = {
    title: canReview ? 'Department review queue' : 'Assigned department overview',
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
    label: 'Workflow mode',
    value: canReview ? 'Review' : 'Read only',
    detail: canReview ? 'Can confirm reviews' : 'View-only scope',
  });

  return (
    <DashboardWorkspace
      title="Staff dashboard"
      user={user}
      subtitle="Department-scoped records assigned to your role."
      roleBadge={(
        <p className="role-meta">
          <span>Role</span>
          <strong className="role-pill">{roleLabel}</strong>
        </p>
      )}
      banner={banner}
      summaryCards={summaryCards}
      mainContent={(
        <>
          {notice && <StatusMessage tone={notice.tone}>{notice.message}</StatusMessage>}
          <RecordList
            result={records}
            headingId="staff-records-heading"
            title="Assigned records"
            emptyMessage="There are no records in your assignments."
            showActionColumn={canReview}
            filter={filter}
            onFilterChange={setFilter}
            renderActions={(record) => canReview && record.reviewStatus === 'pending' && (
              <button
                type="button"
                className="btn-review"
                aria-label={`Mark ${record.summary} reviewed`}
                disabled={pending}
                onClick={() => submitReview(record.id)}
              >
                Mark as reviewed
              </button>
            )}
          />
          <StaffRegistrationsOverview registrationsState={registrationsState} />
        </>
      )}
    />
  );
}

export default function StaffDashboard() {
  const { user } = useSession();
  const canRead = user.capabilities.includes('staff:records:read');
  const canReadRegistrations = user.capabilities.includes('staff:registrations:read');
  const records = useRecordList(listStaffRecords, canRead);
  const registrationsState = useStaffRegistrations(canReadRegistrations);
  const roleLabel = roleNames[user.role] || 'Staff';

  return (
    <Routes>
      <Route
        index
        element={(
          <StaffDashboardHome
            user={user}
            roleLabel={roleLabel}
            records={records}
            registrationsState={registrationsState}
          />
        )}
      />
      <Route
        path="registrations"
        element={(
          <StaffRegistrationsPage
            user={user}
            roleLabel={roleLabel}
            registrationsState={registrationsState}
          />
        )}
      />
      <Route path="*" element={<Navigate to="/staff" replace />} />
    </Routes>
  );
}
