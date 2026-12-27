import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import EventCard from '../components/EventCard';
import useAuth from '../context/useAuth';
import { request } from '../util/api';
import { EVENT_CATEGORIES } from '../util/categories';
import { getSocket } from '../util/socket';

function EventsPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialPage = Number(searchParams.get('page') ?? 1);
  const [venueType, setVenueType] = useState(searchParams.get('venueType') ?? '');
  const [category, setCategory] = useState(searchParams.get('category') ?? '');
  const [dateRange, setDateRange] = useState(searchParams.get('dateRange') ?? '');
  const [sort, setSort] = useState(searchParams.get('sort') ?? 'soonest');
  const [search, setSearch] = useState(searchParams.get('search') ?? '');
  const [page, setPage] = useState(
    Number.isInteger(initialPage) && initialPage > 0 ? initialPage : 1
  );
  const [reload, setReload] = useState(0);
  const [result, setResult] = useState(null);
  const queryKey = `${page}:${venueType}:${category}:${dateRange}:${sort}:${search}`;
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

    if (category) {
      params.set('category', category);
    }

    if (dateRange) {
      params.set('dateRange', dateRange);
      params.set('timeZone', Intl.DateTimeFormat().resolvedOptions().timeZone);
    }

    if (sort !== 'soonest') {
      params.set('sort', sort);
    }

    if (search) {
      params.set('search', search);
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
  }, [page, queryKey, reload, search, venueType, category, dateRange, sort]);

  useEffect(() => {
    const socket = getSocket();
    const handleEventChange = () => setReload((value) => value + 1);

    socket.on('events:changed', handleEventChange);

    return () => {
      socket.off('events:changed', handleEventChange);
    };
  }, []);

  function handleVenueChange(event) {
    const nextVenueType = event.target.value;
    setVenueType(nextVenueType);
    setPage(1);

    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('page', '1');
    if (nextVenueType) {
      nextParams.set('venueType', nextVenueType);
    } else {
      nextParams.delete('venueType');
    }
    setSearchParams(nextParams);
  }

  function handleCategoryChange(event) {
    const nextCategory = event.target.value;
    setCategory(nextCategory);
    setPage(1);

    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('page', '1');
    if (nextCategory) {
      nextParams.set('category', nextCategory);
    } else {
      nextParams.delete('category');
    }
    setSearchParams(nextParams);
  }

  function handleDateRangeChange(event) {
    const nextDateRange = event.target.value;
    setDateRange(nextDateRange);
    setPage(1);

    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('page', '1');
    if (nextDateRange) {
      nextParams.set('dateRange', nextDateRange);
    } else {
      nextParams.delete('dateRange');
    }
    setSearchParams(nextParams);
  }

  function handleSortChange(event) {
    const nextSort = event.target.value;
    setSort(nextSort);
    setPage(1);

    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('page', '1');
    if (nextSort === 'soonest') {
      nextParams.delete('sort');
    } else {
      nextParams.set('sort', nextSort);
    }
    setSearchParams(nextParams);
  }

  function handleSearchChange(event) {
    const nextSearch = event.target.value;
    setSearch(nextSearch);
    setPage(1);

    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('page', '1');
    if (nextSearch) {
      nextParams.set('search', nextSearch);
    } else {
      nextParams.delete('search');
    }
    setSearchParams(nextParams);
  }

  function handlePageChange(nextPage) {
    setPage(nextPage);

    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('page', String(nextPage));
    setSearchParams(nextParams);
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
          <div className="event-discovery-controls">
            <label className="search-control">
              <span>Search</span>
              <input
                maxLength="100"
                onChange={handleSearchChange}
                placeholder="Search events"
                type="search"
                value={search}
              />
            </label>
            <label className="filter-control">
              <span>Venue</span>
              <select onChange={handleVenueChange} value={venueType}>
                <option value="">All events</option>
                <option value="physical">In person</option>
                <option value="online">Online</option>
              </select>
            </label>
            <label className="filter-control">
              <span>Category</span>
              <select onChange={handleCategoryChange} value={category}>
                <option value="">All categories</option>
                {EVENT_CATEGORIES.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
            <label className="filter-control">
              <span>Date</span>
              <select onChange={handleDateRangeChange} value={dateRange}>
                <option value="">Any date</option>
                <option value="today">Today</option>
                <option value="this-week">This week</option>
                <option value="upcoming">Upcoming</option>
              </select>
            </label>
            <label className="filter-control">
              <span>Sort</span>
              <select onChange={handleSortChange} value={sort}>
                <option value="soonest">Soonest</option>
                <option value="newest">Newest</option>
                <option value="popular">Most popular</option>
              </select>
            </label>
          </div>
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
                  onClick={() => handlePageChange(page - 1)}
                  type="button"
                >
                  Previous
                </button>
                <span>Page {page} of {pagination.totalPages}</span>
                <button
                  className="button button-outline"
                  disabled={page >= pagination.totalPages}
                  onClick={() => handlePageChange(page + 1)}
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
            <p>
              {search
                ? 'Try another search or broaden your filters.'
                : venueType || category
                  ? 'Try another filter, or check back soon.'
                  : 'Be the first to bring people together.'}
            </p>
            {user && <Link className="button" to="/events/new">Create an event</Link>}
          </div>
        )}
      </section>
    </div>
  );
}

export default EventsPage;
