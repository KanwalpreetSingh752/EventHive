import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import useAuth from '../context/useAuth';

function SiteLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/');
  }

  return (
    <div className="site-shell">
      <header className="site-header">
        <div className="header-content">
          <Link className="brand" to="/">
            <span className="brand-mark">E</span>
            <span>EventHive</span>
          </Link>
          <nav className="main-nav" aria-label="Main navigation">
            <NavLink to="/" end>
              Explore
            </NavLink>
            {user ? (
              <>
                <NavLink className="create-link" to="/events/new">
                  Create event
                </NavLink>
                <div className="user-menu">
                  <span className="user-greeting">Hi, {user.name}</span>
                  <button className="text-button" onClick={handleLogout} type="button">
                    Log out
                  </button>
                </div>
              </>
            ) : (
              <>
                <NavLink to="/login">Log in</NavLink>
                <Link className="button button-small" to="/signup">
                  Sign up
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>
      <main className="main-content">
        <Outlet />
      </main>
      <footer className="site-footer">
        <span>Find your people. Make a plan.</span>
        <span>EventHive</span>
      </footer>
    </div>
  );
}

export default SiteLayout;
