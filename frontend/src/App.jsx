import { Link, Route, Routes } from 'react-router-dom';
import portalLogo from './assets/portal_logo.png';
import RequirePortal from './auth/RequirePortal.jsx';
import SessionProvider, { useSession } from './auth/SessionProvider.jsx';
import PortalShell from './components/PortalShell.jsx';
import SignIn from './pages/SignIn.jsx';
import StaffDashboard from './pages/StaffDashboard.jsx';
import StudentPortal from './pages/StudentPortal.jsx';

function PortalRoutes() {
  return (
    <Routes>
      <Route path="/" element={<SignIn />} />
      <Route path="/sign-in" element={<SignIn />} />
      <Route path="/student/*" element={<RequirePortal audience="student"><StudentPortal /></RequirePortal>} />
      <Route path="/staff/*" element={<RequirePortal audience="staff"><StaffDashboard /></RequirePortal>} />
      <Route path="*" element={<h1>Page not found</h1>} />
    </Routes>
  );
}

function PortalLayout() {
  const { status } = useSession();
  const signedIn = status === 'authenticated';

  return (
    <>
      <a className="skip-link" href="#main">Skip to main content</a>
      {signedIn ? (
        <PortalShell>
          <PortalRoutes />
        </PortalShell>
      ) : (
        <div className="public-shell">
          <header className="site-header site-header--public">
            <div className="site-header__inner site-header__inner--public">
              <div className="public-brand">
                <div className="public-brand__plaque" aria-hidden="true">
                  <img src={portalLogo} alt="" className="public-brand__logo" />
                </div>
                <div className="public-brand__copy">
                  <Link className="site-title site-title--public" to="/">
                    GU-Tech Smart Portal
                  </Link>
                  <span className="public-brand__org">Ghazali University School of Technology</span>
                </div>
              </div>
            </div>
          </header>
          <main id="main" className="page page--public" tabIndex={-1}>
            <Routes>
              <Route path="/" element={<SignIn />} />
              <Route path="/sign-in" element={<SignIn />} />
              <Route
                path="/student/*"
                element={<div className="public-card"><RequirePortal audience="student"><StudentPortal /></RequirePortal></div>}
              />
              <Route
                path="/staff/*"
                element={<div className="public-card"><RequirePortal audience="staff"><StaffDashboard /></RequirePortal></div>}
              />
              <Route path="*" element={<div className="public-card"><h1>Page not found</h1></div>} />
            </Routes>
          </main>
        </div>
      )}
    </>
  );
}

export default function App() {
  return <SessionProvider><PortalLayout /></SessionProvider>;
}
