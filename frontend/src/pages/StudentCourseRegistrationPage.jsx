import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  MAX_SEMESTER_CREDITS,
  registrationErrorMessage,
  submitStudentRegistration,
  withdrawStudentRegistration,
} from '../api/courseRegistrations.js';
import { useSession } from '../auth/SessionProvider.jsx';
import { CheckCircleIcon, ClockIcon, CoursesIcon, RefreshIcon, ShieldIcon } from '../components/Icons.jsx';
import StatusMessage from '../components/StatusMessage.jsx';

const semesterNumbers = [1, 2, 3, 4, 5, 6, 7, 8];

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

export default function StudentCourseRegistrationPage({ user, courseWorkspace }) {
  const { handleAccessError } = useSession();
  const { status, courses, registrations, reload } = courseWorkspace;
  const [targetSemester, setTargetSemester] = useState(1);
  const [semesterFilter, setSemesterFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [busyAction, setBusyAction] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const requestRef = useRef(null);

  useEffect(() => () => {
    requestRef.current?.abort();
  }, []);

  const courseById = useMemo(() => new Map(courses.map((course) => [course.id, course])), [courses]);

  // Index courses already awaiting approval or already approved so duplicate selection is blocked.
  const activeCourseStatus = useMemo(() => {
    const map = new Map();
    for (const registration of registrations) {
      if (registration.status !== 'pending' && registration.status !== 'approved') continue;
      for (const course of registration.courses || []) {
        map.set(course.id, {
          status: registration.status,
          semester: registration.semester,
        });
      }
    }
    return map;
  }, [registrations]);

  // Remove any selected course ID that became pending/approved or non-selectable after a reload.
  useEffect(() => {
    setSelectedIds((current) => current.filter((id) => {
      const course = courseById.get(id);
      return Boolean(course && course.selectable && !activeCourseStatus.has(id));
    }));
  }, [courseById, activeCourseStatus]);

  const selectedCourses = useMemo(
    () => selectedIds.map((id) => courseById.get(id)).filter(Boolean),
    [selectedIds, courseById],
  );
  const selectedCredits = useMemo(
    () => selectedCourses.reduce((sum, course) => sum + Number(course.creditHours || 0), 0),
    [selectedCourses],
  );

  const committedCreditsInSemester = useMemo(
    () => registrations
      .filter((reg) => reg.semester === targetSemester && (reg.status === 'pending' || reg.status === 'approved'))
      .reduce((sum, reg) => sum + Number(reg.totalCredits || 0), 0),
    [registrations, targetSemester],
  );

  const projectedSemesterCredits = committedCreditsInSemester + selectedCredits;
  const exceedsCreditLimit = projectedSemesterCredits > MAX_SEMESTER_CREDITS;
  const busy = busyAction !== null;

  const enrolledCourses = useMemo(() => {
    const list = [];
    for (const registration of registrations) {
      if (registration.status !== 'approved') continue;
      for (const course of registration.courses || []) {
        list.push({
          ...course,
          registrationId: registration.id,
          registrationSemester: registration.semester,
          decidedAt: registration.decidedAt,
        });
      }
    }
    return list;
  }, [registrations]);

  const enrolledCreditsTotal = useMemo(
    () => enrolledCourses.reduce((sum, course) => sum + Number(course.creditHours || 0), 0),
    [enrolledCourses],
  );
  const pendingCount = useMemo(
    () => registrations.filter((reg) => reg.status === 'pending').length,
    [registrations],
  );

  const visibleCourses = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return courses.filter((course) => {
      if (semesterFilter !== 'all' && course.semester !== semesterFilter) return false;
      if (typeFilter === 'lab' && !course.isLab) return false;
      if (typeFilter === 'lecture' && course.isLab) return false;
      if (query) {
        const hay = `${course.code} ${course.title} semester ${course.semester}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });
  }, [courses, semesterFilter, typeFilter, searchQuery]);

  function toggleCourse(course) {
    if (!course.selectable || activeCourseStatus.has(course.id) || busy) return;
    setFeedback(null);
    setSelectedIds((current) => (
      current.includes(course.id)
        ? current.filter((id) => id !== course.id)
        : [...current, course.id]
    ));
  }

  function handleClearSelection() {
    if (busy) return;
    setSelectedIds([]);
    setFeedback(null);
  }

  async function handleSubmit() {
    if (busy || selectedCourses.length === 0) return;
    if (exceedsCreditLimit) {
      setFeedback({
        tone: 'error',
        text: `Maximum ${MAX_SEMESTER_CREDITS} credit hours allowed per semester (${projectedSemesterCredits} / ${MAX_SEMESTER_CREDITS} in Semester ${targetSemester}).`,
      });
      return;
    }

    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setBusyAction('submit');
    setFeedback(null);

    try {
      const created = await submitStudentRegistration(
        { semester: targetSemester, courseIds: selectedCourses.map((course) => course.id) },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      setSelectedIds([]);
      setFeedback({
        tone: 'success',
        text: `Registration #${created.id} submitted for Semester ${created.semester} (${created.totalCredits} credit hours). Status: Pending approval.`,
      });
      reload();
    } catch (error) {
      if (controller.signal.aborted) return;
      if ((error?.status === 401 || error?.code === 'ACCOUNT_UNAVAILABLE') && handleAccessError(error)) return;
      setFeedback({ tone: 'error', text: registrationErrorMessage(error) });
    } finally {
      if (requestRef.current === controller) requestRef.current = null;
      setBusyAction(null);
    }
  }

  async function handleWithdraw(registration) {
    if (busy || registration.status !== 'pending') return;
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setBusyAction(`withdraw-${registration.id}`);
    setFeedback(null);

    try {
      await withdrawStudentRegistration(registration.id, controller.signal);
      if (controller.signal.aborted) return;
      setFeedback({
        tone: 'success',
        text: `Pending registration #${registration.id} was withdrawn.`,
      });
      reload();
    } catch (error) {
      if (controller.signal.aborted) return;
      if ((error?.status === 401 || error?.code === 'ACCOUNT_UNAVAILABLE') && handleAccessError(error)) return;
      setFeedback({ tone: 'error', text: registrationErrorMessage(error) });
      reload();
    } finally {
      if (requestRef.current === controller) requestRef.current = null;
      setBusyAction(null);
    }
  }

  const summaryCards = [
    {
      label: 'Selected credits',
      value: status === 'ready' ? selectedCredits : '—',
      detail: status === 'ready'
        ? `${selectedCourses.length} ${selectedCourses.length === 1 ? 'course' : 'courses'} checked`
        : 'Loading catalog',
      tone: 'lavender',
      icon: CoursesIcon,
    },
    {
      label: `Semester ${targetSemester} load`,
      value: status === 'ready' ? `${projectedSemesterCredits} / ${MAX_SEMESTER_CREDITS}` : '—',
      detail: committedCreditsInSemester > 0
        ? `${committedCreditsInSemester} active + ${selectedCredits} new`
        : `Max ${MAX_SEMESTER_CREDITS} credits per semester`,
      tone: 'sky',
      icon: ShieldIcon,
    },
    {
      label: 'Pending approval',
      value: status === 'ready' ? pendingCount : '—',
      detail: status === 'ready' ? 'Awaiting department review' : 'Loading requests',
      tone: 'amber',
      icon: ClockIcon,
    },
    {
      label: 'Enrolled courses',
      value: status === 'ready' ? enrolledCourses.length : '—',
      detail: status === 'ready' ? `${enrolledCreditsTotal} approved credits` : 'Loading enrollments',
      tone: 'mint',
      icon: CheckCircleIcon,
    },
  ];

  const meterPercent = Math.min(100, Math.round((projectedSemesterCredits / MAX_SEMESTER_CREDITS) * 100));

  return (
    <div className="workspace">
      <div className="workspace__header">
        <div className="workspace__heading-group">
          <div className="workspace__title-row">
            <h1 className="workspace__title">Course registration</h1>
            <span className="role-pill">Student</span>
          </div>
          <p className="workspace__greeting">{user.displayName}</p>
          <p className="workspace__subtitle">
            Browse the BS Computer Science catalog, select up to 18 credit hours per semester, and track department approvals.
          </p>
        </div>
        <div className="panel__controls">
          <Link className="btn-secondary workspace__back-link" to="/student">
            Back to dashboard
          </Link>
        </div>
      </div>

      <section aria-label="Course registration summary">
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

      {feedback && <StatusMessage tone={feedback.tone}>{feedback.text}</StatusMessage>}

      {status === 'loading' && (
        <section className="panel">
          <div className="panel__state">
            <StatusMessage>Loading BS Computer Science course catalog…</StatusMessage>
          </div>
        </section>
      )}

      {status === 'denied' && (
        <section className="panel">
          <div className="panel__state">
            <StatusMessage tone="error">You do not have permission to register for courses.</StatusMessage>
          </div>
        </section>
      )}

      {status === 'error' && (
        <section className="panel">
          <div className="panel__state panel__state--stack">
            <StatusMessage tone="error">Course catalog data could not be loaded. Try again.</StatusMessage>
            <button type="button" onClick={reload}>Retry loading courses</button>
          </div>
        </section>
      )}

      {status === 'ready' && (
        <>
          <section className="panel" aria-labelledby="catalog-heading">
            <div className="panel__header">
              <div>
                <h2 id="catalog-heading" className="panel__title">BS Computer Science course catalog</h2>
                <p className="panel__subtitle">
                  Showing {visibleCourses.length} of {courses.length} catalog entries across Semesters 1–8.
                </p>
              </div>
              <div className="panel__controls">
                <label className="course-select-label" htmlFor="target-semester-select">
                  <span>Registration semester</span>
                  <select
                    id="target-semester-select"
                    className="course-select"
                    value={targetSemester}
                    disabled={busy}
                    onChange={(event) => {
                      setTargetSemester(Number(event.target.value));
                      setFeedback(null);
                    }}
                  >
                    {semesterNumbers.map((num) => (
                      <option key={num} value={num}>
                        Semester {num}
                      </option>
                    ))}
                  </select>
                </label>
                <button type="button" className="btn-secondary" onClick={reload} disabled={busy}>
                  <RefreshIcon />
                  <span>Refresh</span>
                </button>
              </div>
            </div>

            <div className="course-selection-bar" role="region" aria-label="Selected courses summary">
              <div className="course-selection-bar__stats">
                <div className="course-credit-readout">
                  <span className="course-credit-readout__label">
                    Semester {targetSemester} total load:
                  </span>
                  <strong
                    className={`course-credit-readout__value${exceedsCreditLimit ? ' is-over' : ''}`}
                    data-testid="credit-total-readout"
                  >
                    {projectedSemesterCredits} / {MAX_SEMESTER_CREDITS} credit hours
                  </strong>
                  <span className="course-credit-readout__breakdown">
                    ({selectedCredits} selected now
                    {committedCreditsInSemester > 0 ? `, ${committedCreditsInSemester} already submitted/approved` : ''})
                  </span>
                </div>
                <div
                  className="credit-meter"
                  role="progressbar"
                  aria-label={`Semester ${targetSemester} credit hours`}
                  aria-valuemin={0}
                  aria-valuemax={MAX_SEMESTER_CREDITS}
                  aria-valuenow={projectedSemesterCredits}
                >
                  <div
                    className={`credit-meter__fill${exceedsCreditLimit ? ' is-over' : ''}`}
                    style={{ width: `${meterPercent}%` }}
                  />
                </div>
              </div>

              {selectedCourses.length > 0 && (
                <ul className="selected-course-chips" aria-label="Currently selected courses">
                  {selectedCourses.map((course) => (
                    <li key={course.id}>
                      <button
                        type="button"
                        className="selected-course-chip"
                        disabled={busy}
                        onClick={() => toggleCourse(course)}
                        aria-label={`Remove ${course.code} ${course.title} (${course.creditHours} credit hours)`}
                      >
                        <span>{course.code} ({course.creditHours} cr)</span>
                        <span aria-hidden="true">×</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {exceedsCreditLimit && (
                <StatusMessage tone="error">
                  Maximum {MAX_SEMESTER_CREDITS} credit hours per semester exceeded ({projectedSemesterCredits} / {MAX_SEMESTER_CREDITS} credit hours in Semester {targetSemester}). Remove at least {projectedSemesterCredits - MAX_SEMESTER_CREDITS} credit {projectedSemesterCredits - MAX_SEMESTER_CREDITS === 1 ? 'hour' : 'hours'} before submitting.
                </StatusMessage>
              )}

              <div className="course-selection-bar__actions">
                <button
                  type="button"
                  className="profile-upload__submit"
                  disabled={busy || selectedCourses.length === 0 || exceedsCreditLimit}
                  onClick={handleSubmit}
                >
                  {busyAction === 'submit'
                    ? 'Submitting registration…'
                    : `Submit registration (${selectedCredits} cr)`}
                </button>
                {selectedCourses.length > 0 && (
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={busy}
                    onClick={handleClearSelection}
                  >
                    Clear selection
                  </button>
                )}
              </div>
            </div>

            <div className="course-toolbar">
              <div className="filter-group" role="group" aria-label="Filter catalog by semester">
                <button
                  type="button"
                  className={`filter-chip${semesterFilter === 'all' ? ' is-active' : ''}`}
                  aria-pressed={semesterFilter === 'all'}
                  onClick={() => setSemesterFilter('all')}
                >
                  All
                </button>
                {semesterNumbers.map((num) => (
                  <button
                    key={num}
                    type="button"
                    className={`filter-chip${semesterFilter === num ? ' is-active' : ''}`}
                    aria-pressed={semesterFilter === num}
                    onClick={() => setSemesterFilter(num)}
                  >
                    Sem {num}
                  </button>
                ))}
              </div>

              <div className="course-toolbar__filters">
                <div className="filter-group" role="group" aria-label="Filter by course format">
                  {[
                    { id: 'all', label: 'All types' },
                    { id: 'lecture', label: 'Theory' },
                    { id: 'lab', label: 'Labs' },
                  ].map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      className={`filter-chip${typeFilter === option.id ? ' is-active' : ''}`}
                      aria-pressed={typeFilter === option.id}
                      onClick={() => setTypeFilter(option.id)}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
                <input
                  type="search"
                  className="course-search-input"
                  aria-label="Search courses by code or title"
                  placeholder="Search code or title…"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                />
              </div>
            </div>

            {visibleCourses.length === 0 ? (
              <div className="empty-state">
                <p className="empty-state__message">No courses match the active filters.</p>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setSemesterFilter('all');
                    setTypeFilter('all');
                    setSearchQuery('');
                  }}
                >
                  Reset filters
                </button>
              </div>
            ) : (
              <div className="record-table-wrap">
                <table className="record-table course-table">
                  <thead>
                    <tr>
                      <th scope="col">Select</th>
                      <th scope="col">Semester</th>
                      <th scope="col">Code</th>
                      <th scope="col">Course title</th>
                      <th scope="col">Credit hours</th>
                      <th scope="col">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleCourses.map((course) => {
                      const activeInfo = activeCourseStatus.get(course.id);
                      const isSelected = selectedIds.includes(course.id);
                      const disabledReason = !course.selectable
                        ? 'unclear'
                        : activeInfo
                          ? activeInfo.status
                          : null;
                      return (
                        <tr
                          key={course.id}
                          className={isSelected ? 'course-row--selected' : undefined}
                        >
                          <td className="course-table__check">
                            <span className="record-table__mobile-label">Select</span>
                            <label className="course-checkbox-wrap">
                              <input
                                type="checkbox"
                                className="course-checkbox"
                                checked={isSelected}
                                disabled={busy || Boolean(disabledReason)}
                                aria-label={`Select ${course.code} ${course.title} (${course.creditHours ?? 'unspecified'} credit hours)`}
                                onChange={() => toggleCourse(course)}
                              />
                            </label>
                          </td>
                          <td className="course-table__sem">
                            <span className="record-table__mobile-label">Semester</span>
                            <span className="semester-chip">Semester {course.semester}</span>
                          </td>
                          <td className="course-table__code">
                            <span className="record-table__mobile-label">Code</span>
                            <div className="course-code-cell">
                              <span className="course-code">{course.code}</span>
                              {course.isLab && <span className="lab-badge">Lab</span>}
                            </div>
                          </td>
                          <td className="record-table__primary">
                            <span className="record-table__mobile-label">Course title</span>
                            <h3 className="record-table__title">{course.title}</h3>
                            {course.coreRequirement && course.coreRequirement !== 'X' && (
                              <span className="course-prereq-note">
                                Catalog core/prereq marker: {course.coreRequirement}
                              </span>
                            )}
                            {course.catalogNote && (
                              <p className="course-catalog-note">{course.catalogNote}</p>
                            )}
                          </td>
                          <td className="course-table__credits">
                            <span className="record-table__mobile-label">Credit hours</span>
                            {course.creditHours !== null ? (
                              <span className="credit-hours-value">{course.creditHours} cr</span>
                            ) : (
                              <span className="coming-soon-pill">Unspecified in PDF</span>
                            )}
                          </td>
                          <td className="record-table__status">
                            <span className="record-table__mobile-label">Status</span>
                            {disabledReason === 'approved' ? (
                              <span className="status-pill status-pill--reviewed">Enrolled</span>
                            ) : disabledReason === 'pending' ? (
                              <span className="status-pill status-pill--pending">Pending</span>
                            ) : disabledReason === 'unclear' ? (
                              <span className="coming-soon-pill">Clarification needed</span>
                            ) : (
                              <span className="course-available-text">Available</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="catalog-discrepancy-box" aria-label="Source catalog notes">
              <p className="catalog-discrepancy-box__title">BS Computer Science catalog notes (from source PDF)</p>
              <ul className="catalog-discrepancy-box__list">
                <li>
                  <strong>MD101 (Semester 1):</strong> Title states &ldquo;Non credit Basic Maths I for non-maths&rdquo; while the Credit Hours column lists 3 and the Semester 1 Total is 16 excluding MD101. Left unselectable pending clarification.
                </li>
                <li>
                  <strong>MD102 (Semester 2):</strong> Course code MD102 is used twice (&ldquo;Internship I&rdquo; and &ldquo;Deficiency Course: Basic Maths II Copy&rdquo;) with blank credit hours; both are left unselectable rather than guessing credit values.
                </li>
                <li>
                  <strong>Semester 2 total mismatch:</strong> Individual listed credits in Semester 2 sum to 18 (3+1+3+3+3+3+2), while the PDF prints Total 17 (degree sum across Semesters 1–8 equals 132 when Semester 2 is 18).
                </li>
                <li>
                  <strong>Placeholder codes &amp; streams:</strong> Electives III–VII use <code>CS-XXX</code> and Professional Practices in IT uses <code>CSXXX</code>. Page 5 lists specialized stream topics without course codes or credits.
                </li>
              </ul>
            </div>
          </section>

          <section id="my-registrations-panel" className="panel" aria-labelledby="my-registrations-heading">
            <div className="panel__header">
              <div>
                <h2 id="my-registrations-heading" className="panel__title">My registration submissions</h2>
                <p className="panel__subtitle">
                  Track pending, approved, and rejected requests owned by your student account.
                </p>
              </div>
            </div>

            {registrations.length === 0 ? (
              <div className="empty-state">
                <p className="empty-state__message">
                  You have not submitted any course registrations yet.
                </p>
              </div>
            ) : (
              <div className="record-table-wrap">
                <table className="record-table">
                  <thead>
                    <tr>
                      <th scope="col">Request</th>
                      <th scope="col">Courses</th>
                      <th scope="col">Credits</th>
                      <th scope="col">Status</th>
                      <th scope="col">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {registrations.map((reg) => {
                      const pill = statusPillInfo(reg.status);
                      return (
                        <tr key={reg.id}>
                          <td className="record-table__primary">
                            <span className="record-table__mobile-label">Request</span>
                            <h3 className="record-table__title">
                              Semester {reg.semester} <span className="record-id">#{reg.id}</span>
                            </h3>
                            <p className="course-catalog-note">
                              Submitted {formatDateTime(reg.submittedAt)}
                              {reg.decidedAt ? ` · Decided ${formatDateTime(reg.decidedAt)}` : ''}
                            </p>
                            {reg.decisionNote && (
                              <p className="course-decision-note">
                                Note: {reg.decisionNote}
                              </p>
                            )}
                          </td>
                          <td>
                            <span className="record-table__mobile-label">Courses</span>
                            <ul className="reg-course-list">
                              {reg.courses.map((course) => (
                                <li key={course.id}>
                                  <span className="reg-course-list__code">{course.code}</span>{' '}
                                  <span>{course.title}</span>{' '}
                                  <span className="reg-course-list__cr">({course.creditHours} cr)</span>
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
                            <span className="record-table__mobile-label">Action</span>
                            {reg.status === 'pending' ? (
                              <button
                                type="button"
                                className="btn-danger-outline"
                                disabled={busy}
                                aria-label={`Withdraw registration #${reg.id}`}
                                onClick={() => handleWithdraw(reg)}
                              >
                                {busyAction === `withdraw-${reg.id}` ? 'Withdrawing…' : 'Withdraw'}
                              </button>
                            ) : (
                              <span className="record-table__done-note">
                                {reg.status === 'approved' ? 'Enrolled' : 'Closed (re-selection allowed)'}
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

          <section id="enrolled-courses-panel" className="panel" aria-labelledby="enrolled-courses-heading">
            <div className="panel__header">
              <div>
                <h2 id="enrolled-courses-heading" className="panel__title">Enrolled Courses</h2>
                <p className="panel__subtitle">
                  {enrolledCourses.length > 0
                    ? `${enrolledCourses.length} approved ${enrolledCourses.length === 1 ? 'course' : 'courses'} (${enrolledCreditsTotal} credit hours total).`
                    : 'Courses appear here after an authorized staff reviewer approves your registration.'}
                </p>
              </div>
            </div>

            {enrolledCourses.length === 0 ? (
              <div className="empty-state">
                <p className="empty-state__message">
                  No enrolled courses yet. Submit a registration above and wait for department approval.
                </p>
              </div>
            ) : (
              <div className="record-table-wrap">
                <table className="record-table">
                  <thead>
                    <tr>
                      <th scope="col">Course</th>
                      <th scope="col">Code</th>
                      <th scope="col">Registered term</th>
                      <th scope="col">Credit hours</th>
                      <th scope="col">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {enrolledCourses.map((course) => (
                      <tr key={`${course.registrationId}-${course.id}`}>
                        <td className="record-table__primary">
                          <span className="record-table__mobile-label">Course</span>
                          <h3 className="record-table__title">{course.title}</h3>
                          <span className="course-catalog-note">
                            Catalog Semester {course.semester} · Request #{course.registrationId}
                          </span>
                        </td>
                        <td className="course-table__code">
                          <span className="record-table__mobile-label">Code</span>
                          <div className="course-code-cell">
                            <span className="course-code">{course.code}</span>
                            {course.isLab && <span className="lab-badge">Lab</span>}
                          </div>
                        </td>
                        <td className="course-table__sem">
                          <span className="record-table__mobile-label">Registered term</span>
                          <span className="semester-chip">Semester {course.registrationSemester}</span>
                        </td>
                        <td className="course-table__credits">
                          <span className="record-table__mobile-label">Credit hours</span>
                          <span className="credit-hours-value">{course.creditHours} cr</span>
                        </td>
                        <td className="record-table__status">
                          <span className="record-table__mobile-label">Status</span>
                          <span className="status-pill status-pill--reviewed">Enrolled</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
