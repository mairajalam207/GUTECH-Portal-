import { CalendarIcon, CheckCircleIcon, ClockIcon, CampusBannerIllustration, RecordsIcon, ShieldIcon } from './Icons.jsx';

const capabilityLabels = {
  'student:records:read': 'View personal records',
  'student:courses:register': 'Select and submit course registrations',
  'staff:records:read': 'View assigned department records',
  'staff:records:review': 'Mark assigned records as reviewed',
  'staff:registrations:read': 'View assigned course registrations',
  'staff:registrations:review': 'Approve or reject course registrations',
};

const upcomingByAudience = {
  student: [
    { name: 'Applications & complaints', note: 'Track student requests and review status.', tone: 'amber' },
    { name: 'In-app alerts', note: 'Follow live updates on your submissions.', tone: 'sky' },
    { name: 'Grades & attendance', note: 'View transcript marks and attendance summaries.', tone: 'lavender' },
  ],
  staff: [
    { name: 'Applications & complaints queue', note: 'Triage submissions assigned to your role.', tone: 'amber' },
    { name: 'In-app alerts', note: 'Monitor queue activity and confirmations.', tone: 'sky' },
    { name: 'Academic reports', note: 'Review department enrollment and outcome summaries.', tone: 'lavender' },
  ],
};

function formatDisplayDate(now = new Date()) {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(now);
}

function buildCalendarModel(now = new Date()) {
  const year = now.getFullYear();
  const month = now.getMonth();
  const todayDate = now.getDate();
  const monthLabel = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(now);
  const firstDay = new Date(year, month, 1);
  // Shift JS Sunday=0..Saturday=6 into Monday=0..Sunday=6 to match academic calendar convention.
  const leadingBlanks = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < leadingBlanks; i += 1) {
    cells.push({ key: `blank-${i}`, day: null, isToday: false });
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push({ key: `day-${day}`, day, isToday: day === todayDate });
  }
  return { monthLabel, cells };
}

export function buildRecordSummaryCards(recordsResult, scopeCard) {
  const ready = recordsResult.status === 'ready';
  const items = ready ? recordsResult.records : [];
  const total = ready ? items.length : '—';
  const pending = ready ? items.filter((item) => item.reviewStatus === 'pending').length : '—';
  const reviewed = ready ? items.filter((item) => item.reviewStatus === 'reviewed').length : '—';

  return [
    {
      label: 'Total records',
      value: total,
      detail: ready ? 'Loaded in view' : 'Loading data',
      tone: 'lavender',
      icon: RecordsIcon,
    },
    {
      label: 'Pending review',
      value: pending,
      detail: ready ? 'Awaiting action' : 'Loading data',
      tone: 'amber',
      icon: ClockIcon,
    },
    {
      label: 'Reviewed',
      value: reviewed,
      detail: ready ? 'Completed' : 'Loading data',
      tone: 'mint',
      icon: CheckCircleIcon,
    },
    {
      ...scopeCard,
      tone: 'sky',
      icon: ShieldIcon,
    },
  ];
}

export default function DashboardWorkspace({
  title,
  user,
  subtitle,
  roleBadge,
  topContent,
  banner,
  summaryCards,
  mainContent,
}) {
  const now = new Date();
  const upcoming = upcomingByAudience[user.audience] || [];
  const activeCapabilities = (user.capabilities || []).map(
    (code) => capabilityLabels[code] || code,
  );
  const calendar = buildCalendarModel(now);
  const bannerSection = banner && (
    <section className="hero-banner" aria-labelledby="workspace-banner-heading">
      <div className="hero-banner__copy">
        <h2 id="workspace-banner-heading" className="hero-banner__title">
          {banner.title}
        </h2>
        <p className="hero-banner__description">{banner.description}</p>
        {banner.ctaLabel && banner.onCtaClick && (
          <button
            type="button"
            className="hero-banner__cta"
            onClick={banner.onCtaClick}
          >
            {banner.ctaLabel}
          </button>
        )}
      </div>
      <CampusBannerIllustration />
    </section>
  );
  const summarySection = (
    <section aria-label="Record summary">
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
  );

  return (
    <div className="workspace">
      <div className="workspace__header">
        <div className="workspace__heading-group">
          <div className="workspace__title-row">
            <h1 className="workspace__title">{title}</h1>
            {roleBadge}
          </div>
          <p className="workspace__greeting">
            Welcome, {user.displayName}
          </p>
          {subtitle && <p className="workspace__subtitle">{subtitle}</p>}
        </div>
        <p className="workspace__date">
          <CalendarIcon />
          <span>{formatDisplayDate(now)}</span>
        </p>
      </div>

      <div className="workspace__grid">
        <div className="workspace__primary">
          {topContent ? (
            <>
              {topContent}
              {summarySection}
              {bannerSection}
            </>
          ) : (
            <>
              {bannerSection}
              {summarySection}
            </>
          )}

          {mainContent}
        </div>

        <aside className="workspace__rail" aria-label="Account, calendar, and upcoming modules">
          <section className="rail-card rail-card--calendar" aria-labelledby="portal-calendar-heading">
            <div className="rail-card__header">
              <h2 id="portal-calendar-heading" className="rail-card__title">{calendar.monthLabel}</h2>
              <span className="calendar-today-badge">Today</span>
            </div>
            <div className="mini-calendar" role="group" aria-label={`${calendar.monthLabel} calendar`}>
              <div className="mini-calendar__weekdays" aria-hidden="true">
                <span>Mo</span>
                <span>Tu</span>
                <span>We</span>
                <span>Th</span>
                <span>Fr</span>
                <span>Sa</span>
                <span>Su</span>
              </div>
              <div className="mini-calendar__days">
                {calendar.cells.map((cell) => (
                  <span
                    key={cell.key}
                    className={`mini-calendar__day${cell.day === null ? ' is-blank' : ''}${cell.isToday ? ' is-today' : ''}`}
                    aria-current={cell.isToday ? 'date' : undefined}
                  >
                    {cell.day}
                  </span>
                ))}
              </div>
            </div>
          </section>

          <section className="rail-card" aria-labelledby="account-summary-heading">
            <h2 id="account-summary-heading" className="rail-card__title">Account &amp; access</h2>
            <dl className="account-facts">
              <div className="account-facts__row">
                <dt>Signed in as</dt>
                <dd>{user.displayName}</dd>
              </div>
              <div className="account-facts__row">
                <dt>Portal</dt>
                <dd>{user.audience === 'student' ? 'Student' : 'Staff'}</dd>
              </div>
              <div className="account-facts__row">
                <dt>Session</dt>
                <dd>
                  <span className="status-pill status-pill--reviewed">Active</span>
                </dd>
              </div>
            </dl>
            <div className="capability-block">
              <p className="capability-block__heading">Active permissions</p>
              {activeCapabilities.length ? (
                <ul className="capability-list">
                  {activeCapabilities.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              ) : (
                <p className="capability-block__empty">No record permissions assigned.</p>
              )}
            </div>
          </section>

          <section className="rail-card" aria-labelledby="roadmap-heading">
            <div className="rail-card__header">
              <h2 id="roadmap-heading" className="rail-card__title">Planned portal tools</h2>
              <span className="coming-soon-pill">Coming soon</span>
            </div>
            <ul className="roadmap-list">
              {upcoming.map((item) => (
                <li key={item.name} className={`roadmap-item roadmap-item--${item.tone}`}>
                  <span className="roadmap-item__name">{item.name}</span>
                  <p className="roadmap-item__note">{item.note}</p>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
