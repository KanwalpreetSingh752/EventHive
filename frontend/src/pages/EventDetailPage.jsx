import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import useAuth from '../context/useAuth';
import { formatEventDate } from '../util/date';
import { request } from '../util/api';
import { getSocket } from '../util/socket';

function EventDetailPage() {
  const { eventId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [event, setEvent] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const isOwner = Boolean(user && event && event.creatorId === user.id);

  useEffect(() => {
    let ignore = false;

    request(`/api/events/${eventId}`)
      .then((response) => {
        if (!ignore) {
          setEvent(response.event);
        }
      })
      .catch((requestError) => {
        if (!ignore) {
          setError(requestError.message);
        }
      })
      .finally(() => {
        if (!ignore) {
          setIsLoading(false);
        }
      });

    return () => {
      ignore = true;
    };
  }, [eventId]);

  useEffect(() => {
    const socket = getSocket();
    const handleRsvpChange = ({ eventId: changedEventId, attendeeCount }) => {
      if (changedEventId !== eventId) {
        return;
      }

      setEvent((currentEvent) => (
        currentEvent
          ? { ...currentEvent, attendeeCount: attendeeCount }
          : currentEvent
      ));
    };

    socket.on('events:rsvp-changed', handleRsvpChange);

    return () => {
      socket.off('events:rsvp-changed', handleRsvpChange);
    };
  }, [eventId]);

  async function handleDelete() {
    if (!window.confirm('Delete this event? This action cannot be undone.')) {
      return;
    }

    setDeleteError('');
    setIsDeleting(true);

    try {
      await request(`/api/events/${eventId}`, { method: 'DELETE' });
      navigate('/');
    } catch (requestError) {
      setDeleteError(requestError.message);
      setIsDeleting(false);
    }
  }

  if (isLoading) {
    return <div className="loading-state page-container">Loading event…</div>;
  }

  if (error || !event) {
    return (
      <div className="page-container">
        <Link className="back-link" to="/">← Back to events</Link>
        <div className="form-error" role="alert">{error || 'Event not found'}</div>
      </div>
    );
  }

  return (
    <article className="page-container detail-page">
      <Link className="back-link" to="/">← All events</Link>
      <div className={`detail-banner ${event.venueType}`}>
        <span className="event-type">{event.venueType === 'online' ? 'Online event' : 'In-person event'}</span>
        {event.posterUrl ? (
          <img className="detail-poster" src={event.posterUrl} alt={`${event.title} poster`} />
        ) : (
          <span className="detail-banner-mark" aria-hidden="true">{event.venueType === 'online' ? '✦' : '✳'}</span>
        )}
      </div>
      <div className="detail-layout">
        <div className="detail-main">
          <p className="event-date">{formatEventDate(event.startAt, event.timeZone)}</p>
          <h1>{event.title}</h1>
          <p className="detail-description">{event.description}</p>
          {deleteError && <div className="form-error" role="alert">{deleteError}</div>}
          {isOwner && (
            <div className="detail-actions">
              <Link className="button button-outline" to={`/events/${event.id}/edit`}>Edit event</Link>
              <button className="button button-danger" disabled={isDeleting} onClick={handleDelete} type="button">
                {isDeleting ? 'Deleting…' : 'Delete event'}
              </button>
            </div>
          )}
        </div>
        <aside className="event-info">
          <div className="info-row">
            <span className="info-icon" aria-hidden="true">◷</span>
            <div>
              <span className="info-label">Date and time</span>
              <strong>{formatEventDate(event.startAt, event.timeZone)}</strong>
              <span className="info-subtle">Ends {formatEventDate(event.endAt, event.timeZone, { year: undefined })}</span>
              <span className="info-subtle">{event.timeZone}</span>
            </div>
          </div>
          <div className="info-row">
            <span className="info-icon" aria-hidden="true">{event.venueType === 'online' ? '◎' : '⌖'}</span>
            <div>
              <span className="info-label">Where</span>
              {event.venueType === 'online' ? (
                <a href={event.venue} rel="noreferrer" target="_blank">{event.venue}</a>
              ) : (
                <strong>{event.venue}</strong>
              )}
            </div>
          </div>
          {isOwner && <div className="owner-note">You’re hosting this event.</div>}
        </aside>
      </div>
    </article>
  );
}

export default EventDetailPage;
