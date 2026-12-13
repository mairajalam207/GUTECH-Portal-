import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { portalPath, useSession } from '../auth/SessionProvider.jsx';
import {
  BellIcon,
  BrandMark,
  CloseIcon,
  CommunityChatIcon,
  CoursesIcon,
  DashboardIcon,
  GradeIcon,
  MenuIcon,
  RequestsIcon,
  SignOutIcon,
  UserProfileIcon,
} from './Icons.jsx';
import { initialsFromName } from './StudentProfilePhoto.jsx';

const topbarUtilities = [
  {
    id: 'community',
    label: 'Community chat',
    description:
      'A shared space for students and staff to discuss university events and campus activities will appear here once enabled.',
    tone: 'lavender',
    icon: CommunityChatIcon,
  },
  {
    id: 'notifications',
    label: 'Portal alerts',
    description:
      'Alerts for record reviews, course enrollment updates, and department announcements will appear here once enabled.',
    tone: 'sky',
    icon: BellIcon,
  },
];

const plannedNavigation = {
  student: [
    { label: 'Applications & complaints', icon: RequestsIcon },
    { label: 'In-app alerts', icon: BellIcon },
    { label: 'Grades & attendance', icon: GradeIcon },
  ],
  staff: [
    { label: 'Applications & complaints', icon: RequestsIcon },
    { label: 'In-app alerts', icon: BellIcon },
    { label: 'Academic reports', icon: GradeIcon },
  ],
};

export default function PortalShell({ children }) {
  const { user, signOut } = useSession();
  const { pathname } = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [openPopover, setOpenPopover] = useState(null);
  const menuButtonRef = useRef(null);
  const closeButtonRef = useRef(null);
  const topbarActionsRef = useRef(null);
  const utilityButtonRefs = useRef({});
  const homePath = portalPath(user.audience);
  const portalLabel = user.audience === 'student' ? 'Student portal' : 'Staff dashboard';
  const contextLabel = user.audience === 'student' ? 'Academic records workspace' : 'Department review workspace';
  const plannedItems = plannedNavigation[user.audience] || [];

  useEffect(() => {
    setDrawerOpen(false);
    setOpenPopover(null);
  }, [pathname]);

  useEffect(() => {
    if (!drawerOpen) return undefined;
    setOpenPopover(null);
    closeButtonRef.current?.focus();
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setDrawerOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  useEffect(() => {
    if (!openPopover) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        const trigger = utilityButtonRefs.current[openPopover];
        setOpenPopover(null);
        trigger?.focus();
      }
    };
    const onPointerDown = (event) => {
      if (topbarActionsRef.current && !topbarActionsRef.current.contains(event.target)) {
        setOpenPopover(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [openPopover]);

  function togglePopover(id) {
    setOpenPopover((current) => (current === id ? null : id));
  }

  function closePopover(id, restoreFocus = false) {
    setOpenPopover(null);
    if (restoreFocus) {
      utilityButtonRefs.current[id]?.focus();
    }
  }

  function closeDrawer() {
    setDrawerOpen(false);
    menuButtonRef.current?.focus();
  }

  return (
    <div className="app-shell">
      {drawerOpen && (
        <div
          className="sidebar-backdrop"
          aria-hidden="true"
          onClick={closeDrawer}
        />
      )}

      <aside
        id="portal-sidebar"
        className={`portal-sidebar${drawerOpen ? ' is-open' : ''}`}
        aria-label="Portal navigation"
      >
        <div className="portal-sidebar__top">
          <Link className="portal-brand portal-brand--sidebar" to={homePath}>
            <span className="portal-brand__mark"><BrandMark size={19} /></span>
            <span className="portal-brand__text">GU-Tech Smart Portal</span>
          </Link>
          <span className="portal-brand portal-brand--drawer" aria-hidden="true">
            <span className="portal-brand__mark"><BrandMark size={19} /></span>
            <span className="portal-brand__text">GU-Tech Smart Portal</span>
          </span>
          <button
            ref={closeButtonRef}
            type="button"
            className="sidebar-close"
            aria-label="Close navigation menu"
            onClick={closeDrawer}
          >
            <CloseIcon />
          </button>
        </div>

        <nav className="sidebar-nav" aria-label="Main navigation">
          <div className="sidebar-group">
            <p className="sidebar-group__title">Workspace</p>
            <ul className="sidebar-list">
              <li>
                <NavLink
                  to={homePath}
                  end
                  className={({ isActive }) => `sidebar-link${isActive ? ' is-active' : ''}`}
                  onClick={() => setDrawerOpen(false)}
                >
                  <DashboardIcon />
                  <span>{portalLabel}</span>
                </NavLink>
              </li>
              {user.audience === 'student' && (
                <>
                  <li>
                    <NavLink
                      to="/student/courses"
                      className={({ isActive }) => `sidebar-link${isActive ? ' is-active' : ''}`}
                      onClick={() => setDrawerOpen(false)}
                    >
                      <CoursesIcon />
                      <span>Course registration</span>
                    </NavLink>
                  </li>
                  <li>
                    <NavLink
                      to="/student/profile"
                      className={({ isActive }) => `sidebar-link${isActive ? ' is-active' : ''}`}
                      onClick={() => setDrawerOpen(false)}
                    >
                      <UserProfileIcon />
                      <span>My Profile</span>
                    </NavLink>
                  </li>
                </>
              )}
              {user.audience === 'staff' && (
                <li>
                  <NavLink
                    to="/staff/registrations"
                    className={({ isActive }) => `sidebar-link${isActive ? ' is-active' : ''}`}
                    onClick={() => setDrawerOpen(false)}
                  >
                    <CoursesIcon />
                    <span>Course approvals</span>
                  </NavLink>
                </li>
              )}
            </ul>
          </div>

          <div className="sidebar-group">
            <div className="sidebar-group__header">
              <p className="sidebar-group__title">Academic modules</p>
              <span className="coming-soon-tag">Coming soon</span>
            </div>
            <ul className="sidebar-list">
              {plannedItems.map(({ label, icon: Icon }) => (
                <li key={label} className="sidebar-planned-item">
                  <span className="sidebar-planned-item__label">
                    <Icon />
                    <span>{label}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </nav>

        <div className="portal-sidebar__footer">
          <button
            type="button"
            className="sidebar-signout"
            onClick={signOut}
          >
            <SignOutIcon />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      <div className="app-shell__content">
        <header className="portal-topbar">
          <div className="portal-topbar__left">
            <button
              ref={menuButtonRef}
              type="button"
              className="topbar-menu-btn"
              aria-label="Open navigation menu"
              aria-expanded={drawerOpen}
              aria-controls="portal-sidebar"
              onClick={() => setDrawerOpen(true)}
            >
              <MenuIcon />
            </button>
            <Link className="portal-brand portal-brand--mobile" to={homePath}>
              <span className="portal-brand__mark portal-brand__mark--dark"><BrandMark size={18} /></span>
              <span className="portal-brand__text">GU-Tech Smart Portal</span>
            </Link>
            <span className="topbar-context">{contextLabel}</span>
          </div>

          <div className="portal-topbar__right">
            <div
              className="topbar-actions"
              ref={topbarActionsRef}
              onBlur={(event) => {
                if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
                  setOpenPopover(null);
                }
              }}
            >
              {topbarUtilities.map(({ id, label, description, tone, icon: Icon }) => {
                const isOpen = openPopover === id;
                const panelId = `topbar-popover-${id}`;
                const titleId = `topbar-popover-title-${id}`;
                return (
                  <div key={id} className="topbar-popover-anchor">
                    <button
                      ref={(node) => {
                        utilityButtonRefs.current[id] = node;
                      }}
                      type="button"
                      className={`topbar-icon-btn${isOpen ? ' is-active' : ''}`}
                      aria-label={label}
                      aria-expanded={isOpen}
                      aria-controls={isOpen ? panelId : undefined}
                      title={label}
                      onClick={() => togglePopover(id)}
                    >
                      <Icon />
                    </button>
                    {isOpen && (
                      <section
                        id={panelId}
                        className="topbar-popover"
                        aria-labelledby={titleId}
                      >
                        <div className="topbar-popover__header">
                          <div className="topbar-popover__heading">
                            <span className={`topbar-popover__icon topbar-popover__icon--${tone}`} aria-hidden="true">
                              <Icon />
                            </span>
                            <div className="topbar-popover__title-wrap">
                              <h2 id={titleId} className="topbar-popover__title">{label}</h2>
                              <span className="coming-soon-pill">Coming soon</span>
                            </div>
                          </div>
                          <button
                            type="button"
                            className="topbar-popover__close"
                            aria-label={`Close ${label}`}
                            onClick={() => closePopover(id, true)}
                          >
                            <CloseIcon />
                          </button>
                        </div>
                        <p className="topbar-popover__body">{description}</p>
                      </section>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="topbar-user">
              <span className="topbar-user__avatar" aria-hidden="true">
                {initialsFromName(user.displayName)}
              </span>
              <span className="topbar-user__name">{user.displayName}</span>
            </div>
            <button
              type="button"
              className="topbar-signout"
              onClick={signOut}
            >
              Sign out
            </button>
          </div>
        </header>

        <main id="main" className="portal-main" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}
