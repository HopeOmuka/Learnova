import { Link } from 'react-router-dom';
import { useAuth } from '../AuthContext';

/** Friendly 404 for unknown URLs instead of silently bouncing to the root. */
export function NotFound() {
  const { user } = useAuth();
  const home = user ? (user.role === 'teacher' ? '/teacher/overview' : '/student/overview') : '/login';
  return (
    <div className="notfound-screen">
      <div className="notfound-card panel-card">
        <span className="notfound-code">404</span>
        <h1>Page not found</h1>
        <p className="muted">
          That address does not match a Learnova page. The page may have moved, or the link may be incomplete.
        </p>
        <div className="btn-row" style={{ justifyContent: 'center' }}>
          <Link className="primary-btn" to={home}><i className="bi bi-house-door" /> Go to my workspace</Link>
          <Link className="ghost-btn" to="/login"><i className="bi bi-box-arrow-in-right" /> Sign in</Link>
        </div>
      </div>
    </div>
  );
}
