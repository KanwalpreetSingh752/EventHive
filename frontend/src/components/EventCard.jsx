import { Link } from 'react-router-dom';
import { getCategoryLabel } from '../util/categories';
import { formatEventDate } from '../util/date';

function EventCard({ event }) {
  return (
    <article className="event-card">
      <div className={`event-card-art ${event.venueType}`}>
        <span className="event-type">{event.venueType === 'online' ? 'Online' : 'In person'}</span>
        <span className="event-category">{getCategoryLabel(event.category)}</span>
        {event.posterUrl ? (
          <img className="event-card-poster" src={event.posterUrl} alt={`${event.title} poster`} />
        ) : (
          <span className="event-art-mark" aria-hidden="true">
            {event.venueType === 'online' ? '✦' : '✳'}
          </span>
        )}
      </div>
      <div className="event-card-content">
        <p className="event-date">{formatEventDate(event.startAt, event.timeZone)}</p>
        <h2>
          <Link to={`/events/${event.id}`}>{event.title}</Link>
        </h2>
        <p className="event-card-description">{event.description}</p>
        <div className="event-card-footer">
          <span className="event-venue">{event.venue}</span>
          <Link className="arrow-link" to={`/events/${event.id}`} aria-label={`View ${event.title}`}>
            <span aria-hidden="true">↗</span>
          </Link>
        </div>
      </div>
    </article>
  );
}

export default EventCard;
