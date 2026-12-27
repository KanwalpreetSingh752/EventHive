import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import useAuth from '../context/useAuth';
import { getErrorMessage, request } from '../util/api';
import { EVENT_CATEGORIES } from '../util/categories';
import { formatDateTimeForInput, toISOStringInTimeZone } from '../util/date';

const initialForm = {
  title: '',
  description: '',
  category: 'community',
  startAt: '',
  endAt: '',
  timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  venueType: 'physical',
  venue: ''
};

function EventFormPage() {
  const { eventId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const isEditing = Boolean(eventId);
  const [form, setForm] = useState(initialForm);
  const [posterFile, setPosterFile] = useState(null);
  const [posterUrl, setPosterUrl] = useState('');
  const [removePoster, setRemovePoster] = useState(false);
  const [posterPreview, setPosterPreview] = useState('');
  const posterPreviewUrl = useRef('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(isEditing);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isOwner, setIsOwner] = useState(!isEditing);

  useEffect(() => () => {
    if (posterPreviewUrl.current) {
      URL.revokeObjectURL(posterPreviewUrl.current);
    }
  }, []);

  useEffect(() => {
    if (!isEditing) {
      return undefined;
    }

    let ignore = false;

    request(`/api/events/${eventId}`)
      .then((response) => {
        if (ignore) {
          return;
        }

        if (response.event.creatorId !== user?.id) {
          setError('You can only edit events that you created.');
          return;
        }

        setIsOwner(true);
        setForm({
          title: response.event.title,
          description: response.event.description,
          category: response.event.category ?? 'community',
          startAt: formatDateTimeForInput(response.event.startAt, response.event.timeZone),
          endAt: formatDateTimeForInput(response.event.endAt, response.event.timeZone),
          timeZone: response.event.timeZone,
          venueType: response.event.venueType,
          venue: response.event.venue
        });
        setPosterUrl(response.event.posterUrl ?? '');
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
  }, [eventId, isEditing, user?.id]);

  function handleChange(event) {
    setForm({
      ...form,
      [event.target.name]: event.target.value
    });
  }

  function handlePosterChange(event) {
    const file = event.target.files[0] ?? null;

    if (posterPreviewUrl.current) {
      URL.revokeObjectURL(posterPreviewUrl.current);
    }

    posterPreviewUrl.current = file ? URL.createObjectURL(file) : '';
    setPosterPreview(posterPreviewUrl.current);
    setPosterFile(file);
    setRemovePoster(false);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setIsSubmitting(true);

    try {
      new Intl.DateTimeFormat('en-US', { timeZone: form.timeZone });
      const eventData = {
        title: form.title.trim(),
        description: form.description.trim(),
        category: form.category,
        startAt: toISOStringInTimeZone(form.startAt, form.timeZone),
        endAt: toISOStringInTimeZone(form.endAt, form.timeZone),
        timeZone: form.timeZone,
        venueType: form.venueType,
        venue: form.venue.trim()
      };
      const body = new FormData();
      Object.entries(eventData).forEach(([key, value]) => body.append(key, value));

      if (posterFile) {
        body.append('poster', posterFile);
      }

      if (removePoster) {
        body.append('removePoster', 'true');
      }

      const response = await request(
        isEditing ? `/api/events/${eventId}` : '/api/events',
        {
          method: isEditing ? 'PUT' : 'POST',
          body: body
        }
      );

      navigate(`/events/${response.event.id}`);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setIsSubmitting(false);
    }
  }

  if (isLoading) {
    return <div className="loading-state page-container">Loading event…</div>;
  }

  if (error && isEditing && !isOwner) {
    return (
      <div className="page-container narrow-container">
        <Link className="back-link" to="/">← Back to events</Link>
        <div className="form-error" role="alert">{error}</div>
      </div>
    );
  }

  return (
    <section className="page-container form-page">
      <Link className="back-link" to={isEditing ? `/events/${eventId}` : '/'}>← Go back</Link>
      <div className="form-heading">
        <span className="eyebrow">{isEditing ? 'Make an update' : 'Bring people together'}</span>
        <h1>{isEditing ? 'Edit your event' : 'Create an event'}</h1>
        <p className="muted">Share the details so people know what they’re saying yes to.</p>
      </div>
      {error && <div className="form-error" role="alert">{error}</div>}
      <form className="event-form" onSubmit={handleSubmit}>
        <label className="full-field">
          Event name
          <input
            maxLength="120"
            minLength="5"
            name="title"
            onChange={handleChange}
            placeholder="A name people will remember"
            required
            value={form.title}
          />
        </label>
        <label className="full-field">
          Description
          <textarea
            maxLength="5000"
            minLength="5"
            name="description"
            onChange={handleChange}
            placeholder="What will happen? Who should come?"
            required
            rows="5"
            value={form.description}
          />
        </label>
        <label>
          Category
          <select name="category" onChange={handleChange} required value={form.category}>
            {EVENT_CATEGORIES.map((category) => (
              <option key={category.value} value={category.value}>{category.label}</option>
            ))}
          </select>
        </label>
        <label>
          Starts
          <input
            name="startAt"
            onChange={handleChange}
            required
            type="datetime-local"
            value={form.startAt}
          />
        </label>
        <label>
          Ends
          <input
            name="endAt"
            onChange={handleChange}
            required
            type="datetime-local"
            value={form.endAt}
          />
        </label>
        <label>
          Time zone
          <input
            name="timeZone"
            onChange={handleChange}
            placeholder="America/New_York"
            required
            value={form.timeZone}
          />
          <span className="field-hint">Use an IANA zone, such as Europe/London.</span>
        </label>
        <label>
          Event type
          <select name="venueType" onChange={handleChange} value={form.venueType}>
            <option value="physical">In person</option>
            <option value="online">Online</option>
          </select>
        </label>
        <label className="full-field">
          {form.venueType === 'online' ? 'Meeting link (HTTPS)' : 'Location'}
          <input
            maxLength="500"
            name="venue"
            onChange={handleChange}
            placeholder={form.venueType === 'online' ? 'https://example.com/meet' : 'Venue or address'}
            required
            type={form.venueType === 'online' ? 'url' : 'text'}
            value={form.venue}
          />
        </label>
        <label className="full-field">
          Event poster
          <input
            accept="image/jpeg,image/png,image/webp"
            name="poster"
            onChange={handlePosterChange}
            type="file"
          />
          <span className="field-hint">JPEG, PNG, or WebP. Maximum file size: 5 MB.</span>
        </label>
        {(posterPreview || (posterUrl && !removePoster)) && (
          <div className="poster-preview full-field">
            <img
              alt="Event poster preview"
              src={posterPreview || posterUrl}
            />
          </div>
        )}
        {posterUrl && !posterFile && (
          <button
            className="button button-outline full-field"
            onClick={() => setRemovePoster(!removePoster)}
            type="button"
          >
            {removePoster ? 'Keep current poster' : 'Remove current poster'}
          </button>
        )}
        <div className="form-actions full-field">
          <Link className="button button-outline" to={isEditing ? `/events/${eventId}` : '/'}>
            Cancel
          </Link>
          <button className="button" disabled={isSubmitting} type="submit">
            {isSubmitting ? 'Saving…' : isEditing ? 'Save changes' : 'Publish event'}
          </button>
        </div>
      </form>
    </section>
  );
}

export default EventFormPage;
