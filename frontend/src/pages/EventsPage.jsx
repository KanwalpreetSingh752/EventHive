import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import EventCard from '../components/EventCard';
import useAuth from '../context/useAuth';
import { request } from '../util/api';
import { getSocket } from '../util/socket';

function EventsPage() {
  const { user } = useAuth();
  const [venueType, setVenueType] = useState('');
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const [result, setResult] = useState(null);
  const queryKey = `${page}:${venueType}`;
  const currentResult = result?.key === queryKey ? result : null;
  const events = currentResult?.events ?? [];
  const pagination = currentResult?.pagination ?? {
    page: page,
    perPage: 9,
    totalItems: 0,
    totalPages: 0
  };
  const isLoading = !currentResult;
  const error = currentResult?.error ?? '';

  useEffect(() => {
    let ignore = false;
    const params = new URLSearchParams({
      page: String(page),
      perPage: '9'
    });

    if (venueType) {
      params.set('venueType', venueType);
    }

    request(`/api/events?${params.toString()}`)
      .then((response) => {
        if (!ignore) {
          setResult({
            key: queryKey,
            events: response.events,
            pagination: response.pagination,
            error: ''
          });
        }
      })
      .catch((requestError) => {
        if (!ignore) {
          setResult({
            key: queryKey,
            events: [],
            pagination: {
              page: page,
              perPage: 9,
              totalItems: 0,
              totalPages: 0
            },
            error: requestError.message
          });
        }
      });

    return () => {
      ignore = true;
    };
  }, [page, queryKey, reload, venueType]);

  useEffect(() => {
    const socket = getSocket();
    const handleEventChange = () => setReload((value) => value + 1);

    socket.on('events:changed', handleEventChange);

    return () => {
      socket.off('events:changed', handleEventChange);
    };
  }, []);

  function handleVenueChange(event) {
    setVenueType(event.target.value);
    setPage(1);
  }

  return (
    <div className="page-container">
      <section className="hero-section">
        <div className="hero-copy">
          <span className="eyebrow">A little more together</span>
          <h1>Make plans worth looking forward to.</h1>
          <p>Discover gatherings, meet your kind of people, and find a reason to get out there.</p>
          {!user && (
            <Link className="button" to="/signup">
              Join the community <span aria-hidden="true">↗</span>
            </Link>
          )}
        </div>
        <div className="hero-art" aria-hidden="true">
          <span className="hero-orbit orbit-one" />
          <span className="hero-orbit orbit-two" />
          <span className="hero-spark">✳</span>
          <span className="hero-spark small">✦</span>
          <span className="hero-note">Meet<br />your people</span>
        </div>
      </section>

      <section className="events-section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Explore</span>
            <h2>Find your next thing</h2>
            <p className="muted">Good plans are better when they’re shared.</p>
          </div>
          <label className="filter-control">
            <span>Show</span>
            <select onChange={handleVenueChange} value={venueType}>
              <option value="">All events</option>
              <option value="physical">In person</option>
              <option value="online">Online</option>
            </select>
          </label>
        </div>

        {error ? (
          <div className="empty-state">
            <h3>We couldn’t load events</h3>
            <p className="form-error" role="alert">{error}</p>
            <button className="button button-outline" onClick={() => setReload(reload + 1)} type="button">
              Try again
            </button>
          </div>
        ) : isLoading ? (
          <div className="loading-state">Finding events…</div>
        ) : events.length > 0 ? (
          <>
            <div className="event-grid">
              {events.map((event) => <EventCard event={event} key={event.id} />)}
            </div>
            <div className="pagination">
              <span>
                {pagination.totalItems} {pagination.totalItems === 1 ? 'event' : 'events'}
              </span>
              <div className="pagination-controls">
                <button
                  className="button button-outline"
                  disabled={page <= 1}
                  onClick={() => setPage(page - 1)}
                  type="button"
                >
                  Previous
                </button>
                <span>Page {page} of {pagination.totalPages}</span>
                <button
                  className="button button-outline"
                  disabled={page >= pagination.totalPages}
                  onClick={() => setPage(page + 1)}
                  type="button"
                >
                  Next
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="empty-state">
            <span className="empty-icon" aria-hidden="true">✳</span>
            <h3>No events just yet</h3>
            <p>{venueType ? 'Try another filter, or check back soon.' : 'Be the first to bring people together.'}</p>
            {user && <Link className="button" to="/events/new">Create an event</Link>}
          </div>
        )}
      </section>
    </div>
  );
}

export default EventsPage;
