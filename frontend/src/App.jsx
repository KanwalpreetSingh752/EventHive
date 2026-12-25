import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import AuthProvider from './context/AuthProvider';
import useAuth from './context/useAuth';
import ProtectedRoute from './components/ProtectedRoute';
import SiteLayout from './components/SiteLayout';
import AuthPage from './pages/AuthPage';
import EventDetailPage from './pages/EventDetailPage';
import EventFormPage from './pages/EventFormPage';
import EventsPage from './pages/EventsPage';
import './App.css';

function LoginPage() {
  return <AuthPage mode="login" />;
}

function SignupPage() {
  return <AuthPage mode="signup" />;
}

function LoginRedirect() {
  const { token } = useAuth();

  if (token) {
    return <Navigate to="/" replace />;
  }

  return (
    <section className="empty-state page-container">
      <span className="eyebrow">Not found</span>
      <h1>That page isn’t here.</h1>
      <Link className="button" to="/">Back to events</Link>
    </section>
  );
}

function AppRoutes() {
  return (
    <Routes>
      <Route element={<SiteLayout />}>
        <Route path="/" element={<EventsPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route
          path="/events/new"
          element={
            <ProtectedRoute>
              <EventFormPage />
            </ProtectedRoute>
          }
        />
        <Route path="/events/:eventId" element={<EventDetailPage />} />
        <Route
          path="/events/:eventId/edit"
          element={
            <ProtectedRoute>
              <EventFormPage />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<LoginRedirect />} />
      </Route>
    </Routes>
  );
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
