import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  decideStaffRegistration,
  registrationErrorMessage,
} from '../api/courseRegistrations.js';
import { useSession } from '../auth/SessionProvider.jsx';
import { CheckCircleIcon, ClockIcon, CoursesIcon, RefreshIcon, ShieldIcon } from '../components/Icons.jsx';
import StatusMessage from '../components/StatusMessage.jsx';

const filterOptions = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'approved', label: 'Approved' },
  { id: 'rejected', label: 'Rejected' },
];

function formatDateTime(iso) {
  if (!iso) return '—';
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return iso;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(parsed));
}

function statusPillInfo(status) {
  if (status === 'approved') return { cls: 'status-pill status-pill--reviewed', label: 'Approved' };
  if (status === 'rejected') return { cls: 'status-pill status-pill--rejected', label: 'Rejected' };
  return { cls: 'status-pill status-pill--pending', label: 'Pending' };
}

export default function StaffRegistrationsPage({ user, roleLabel, registrationsState }) {
  const { handleAccessError } = useSession();
  const { status, registrations, reload } = registrationsState;
  const [filter, setFilter] = useState('all');
  const [notesById, setNotesById] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [reviewDenied, setReviewDenied] = useState(false);
  const [notice, setNotice] = useState(null);
  const requestRef = useRef(null);

  const canReview = !reviewDenied && user.capabilities.includes('staff:registrations:review');

  useEffect(() => () => {
    requestRef.current?.abort();
  }, []);

  const counts = useMemo(() => ({
    all: registrations.length,
    pending: registrations.filter((reg) => reg.status === 'pending').length,
    approved: registrations.filter((reg) => reg.status === 'approved').length,
    rejected: registrations.filter((reg) => reg.status === 'rejected').length,
  }), [registrations]);

  const visibleRegistrations = useMemo(
    () => (filter === 'all' ? registrations : registrations.filter((reg) => reg.status === filter)),
    [registrations, filter],
  );

  async function handleDecision(registrationId, decision) {
    if (!canReview || busyId !== null) return;
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setBusyId(registrationId);
    setNotice({
      tone: 'info',
      message: decision === 'approved' ? 'Approving course registration…' : 'Rejecting course registration…',
    });

    try {
      const note = (notesById[registrationId] || '').trim();
      await decideStaffRegistration(registrationId, { decision, note }, controller.signal);
      if (controller.signal.aborted) return;
      setNotice({
        tone: 'success',
        message: decision === 'approved'
          ? `Registration #${registrationId} approved.`
          : `Registration #${registrationId} rejected.`,
      });
      setNotesById((prev) => {
        const next = { ...prev };
        delete next[registrationId];
        return next;
      });
      reload();
    } catch (error) {
      if (controller.signal.aborted) return;
      if ((error?.status === 401 || error?.code === 'ACCOUNT_UNAVAILABLE') && handleAccessError(error)) return;
      if (error.status === 403) setReviewDenied(true);
      setNotice({
        tone: 'error',
        message: registrationErrorMessage(error, 'Decision could not be recorded. Refresh and verify status.'),
      });
      reload();
    } finally {
      if (requestRef.current === controller) requestRef.current = null;
      setBusyId(null);
    }
  }

  const ready = status === 'ready';
  const summaryCards = [
    {
      label: 'Total requests',
      value: ready ? counts.all : '—',
      detail: ready ? 'In department scope' : 'Loading queue',
      tone: 'lavender',
      icon: CoursesIcon,
    },
    {
      label: 'Pending approval',
      value: ready ? counts.pending : '—',
      detail: ready ? 'Awaiting staff decision' : 'Loading queue',
      tone: 'amber',
      icon: ClockIcon,
    },
    {
      label: 'Approved',
      value: ready ? counts.approved : '—',
      detail: ready ? 'Enrolled students' : 'Loading queue',
      tone: 'mint',
      icon: CheckCircleIcon,
    },
    {
      label: 'Workflow mode',
      value: canReview ? 'Approve / Reject' : 'Read only',
      detail: canReview ? 'Department reviewer' : 'View-only scope',
      tone: 'sky',
      icon: ShieldIcon,
    },
  ];

  return (
    <div className="workspace">
      <div className="workspace__header">
        <div className="workspace__heading-group">
          <div className="workspace__title-row">
            <h1 className="workspace__title">Course approvals</h1>
            <p className="role-meta">
              <span>Role</span>
              <strong className="role-pill">{roleLabel}</strong>
            </p>
          </div>
          <p className="workspace__greeting">{user.displayName}</p>
          <p className="workspace__subtitle">
            Review student course registrations within your assigned department scope.
          </p>
        </div>
        <div className="panel__controls">
          <Link className="btn-secondary workspace__back-link" to="/staff">
            Back to dashboard
          </Link>
        </div>
      </div>

      <section aria-label="Course approval summary">
        <div className="summary-grid">
          {summaryCards.map(({ label, value, detail, tone, icon: Icon }) => (
            <article key={label} className={`summary-card summary-card--${tone}`}>
              <div className="summary-card__top">
                <span className="summary-card__label">{label}</span>
                <span className="summary-card__icon" aria-hidden="true">
                  <Icon />
                </span>
              </div>
              <p className="summary-card__value">{value}</p>
              <p className="summary-card__detail">{detail}</p>
            </article>
          ))}
        </div>
      </section>

      {notice && <StatusMessage tone={notice.tone}>{notice.message}</StatusMessage>}

      <section className="panel" aria-labelledby="staff-registrations-heading">
        <div className="panel__header">
          <div>
            <h2 id="staff-registrations-heading" className="panel__title">Department course registrations</h2>
            {ready && registrations.length > 0 && (
              <p className="panel__subtitle">
                Showing {visibleRegistrations.length} of {registrations.length} {registrations.length === 1 ? 'request' : 'requests'}
              </p>
            )}
          </div>
          {(ready || status === 'error') && (
            <div className="panel__controls">
              {ready && registrations.length > 0 && (
                <div className="filter-group" role="group" aria-label="Filter registrations by status">
                  {filterOptions.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      className={`filter-chip${filter === option.id ? ' is-active' : ''}`}
                      aria-pressed={filter === option.id}
                      onClick={() => setFilter(option.id)}
                    >
                      <span>{option.label}</span>
                      <span className="filter-chip__count">{counts[option.id]}</span>
                    </button>
                  ))}
                </div>
              )}
              <button type="button" className="btn-secondary" onClick={reload} disabled={busyId !== null}>
                <RefreshIcon />
                <span>Refresh</span>
              </button>
            </div>
          )}
        </div>

        {status === 'loading' && (
          <div className="panel__state">
            <StatusMessage>Loading course registrations…</StatusMessage>
          </div>
        )}

        {status === 'denied' && (
          <div className="panel__state">
            <StatusMessage tone="error">You do not have permission to view course registrations.</StatusMessage>
          </div>
        )}

        {status === 'error' && (
          <div className="panel__state panel__state--stack">
            <StatusMessage tone="error">Course registrations could not be loaded. Try again.</StatusMessage>
            <button type="button" onClick={reload}>Retry loading registrations</button>
          </div>
        )}

        {ready && registrations.length === 0 && (
          <div className="empty-state">
            <p className="empty-state__message">
              There are no course registrations in your assignments.
            </p>
          </div>
        )}

        {ready && registrations.length > 0 && visibleRegistrations.length === 0 && (
          <div className="empty-state">
            <p className="empty-state__message">No {filter} course registrations match the active filter.</p>
            <button type="button" className="btn-secondary" onClick={() => setFilter('all')}>
              Reset view
            </button>
          </div>
        )}

        {ready && visibleRegistrations.length > 0 && (
          <div className="record-table-wrap">
            <table className="record-table staff-reg-table">
              <thead>
                <tr>
                  <th scope="col">Student &amp; request</th>
                  <th scope="col">Selected courses</th>
                  <th scope="col">Credits</th>
                  <th scope="col">Status</th>
                  <th scope="col">Decision</th>
                </tr>
              </thead>
              <tbody>
                {visibleRegistrations.map((reg) => {
                  const pill = statusPillInfo(reg.status);
                  const isPending = reg.status === 'pending';
                  const rowBusy = busyId !== null;
                  return (
                    <tr key={reg.id}>
                      <td className="record-table__primary">
                        <span className="record-table__mobile-label">Student &amp; request</span>
                        <h3 className="record-table__title">
                          {reg.student.displayName} <span className="record-id">#{reg.id}</span>
                        </h3>
                        <p className="course-catalog-note">
                          Portal ID #{reg.student.profileId} · {reg.department.name} · Semester {reg.semester}
                        </p>
                        <p className="course-catalog-note">
                          Submitted {formatDateTime(reg.submittedAt)}
                        </p>
                        {reg.decidedByName && (
                          <p className="course-decision-note">
                            Decided by {reg.decidedByName} ({formatDateTime(reg.decidedAt)})
                            {reg.decisionNote ? ` — ${reg.decisionNote}` : ''}
                          </p>
                        )}
                      </td>
                      <td>
                        <span className="record-table__mobile-label">Selected courses</span>
                        <ul className="reg-course-list">
                          {reg.courses.map((course) => (
                            <li key={course.id}>
                              <span className="reg-course-list__code">{course.code}</span>{' '}
                              <span>{course.title}</span>{' '}
                              <span className="reg-course-list__cr">({course.creditHours} cr)</span>
                              {course.isLab && <span className="lab-badge lab-badge--inline">Lab</span>}
                            </li>
                          ))}
                        </ul>
                      </td>
                      <td className="record-table__ref">
                        <span className="record-table__mobile-label">Credits</span>
                        <span className="credit-hours-value">{reg.totalCredits} cr</span>
                      </td>
                      <td className="record-table__status">
                        <span className="record-table__mobile-label">Status</span>
                        <span className={pill.cls}>{pill.label}</span>
                      </td>
                      <td className="record-table__action">
                        <span className="record-table__mobile-label">Decision</span>
                        {canReview && isPending ? (
                          <div className="staff-decision-controls">
                            <input
                              type="text"
                              className="staff-decision-note-input"
                              aria-label={`Decision note for ${reg.student.displayName} registration #${reg.id}`}
                              placeholder="Optional note"
                              maxLength={240}
                              disabled={rowBusy}
                              value={notesById[reg.id] || ''}
                              onChange={(event) => {
                                const value = event.target.value;
                                setNotesById((prev) => ({ ...prev, [reg.id]: value }));
                              }}
                            />
                            <div className="staff-decision-buttons">
                              <button
                                type="button"
                                className="btn-approve"
                                disabled={rowBusy}
                                aria-label={`Approve registration #${reg.id} for ${reg.student.displayName}`}
                                onClick={() => handleDecision(reg.id, 'approved')}
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                className="btn-danger-outline"
                                disabled={rowBusy}
                                aria-label={`Reject registration #${reg.id} for ${reg.student.displayName}`}
                                onClick={() => handleDecision(reg.id, 'rejected')}
                              >
                                Reject
                              </button>
                            </div>
                          </div>
                        ) : (
                          <span className="record-table__done-note">
                            {isPending ? 'View-only scope' : `${pill.label}`}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
