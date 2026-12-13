import { useState } from 'react';
import { RefreshIcon } from './Icons.jsx';
import StatusMessage from './StatusMessage.jsx';

const filterOptions = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'reviewed', label: 'Reviewed' },
];

export default function RecordList({
  result,
  emptyMessage,
  renderActions,
  showActionColumn = Boolean(renderActions),
  headingId,
  title,
  filter: controlledFilter,
  onFilterChange,
}) {
  const { status, records = [], reload } = result;
  const [uncontrolledFilter, setUncontrolledFilter] = useState('all');
  const filter = controlledFilter ?? uncontrolledFilter;
  const setFilter = onFilterChange ?? setUncontrolledFilter;

  const counts = {
    all: records.length,
    pending: records.filter((record) => record.reviewStatus === 'pending').length,
    reviewed: records.filter((record) => record.reviewStatus === 'reviewed').length,
  };

  const visibleRecords = filter === 'all'
    ? records
    : records.filter((record) => record.reviewStatus === filter);

  return (
    <section id={`${headingId}-panel`} className="panel" aria-labelledby={headingId}>
      <div className="panel__header">
        <div>
          <h2 id={headingId} tabIndex={-1} className="panel__title">{title}</h2>
          {status === 'ready' && records.length > 0 && (
            <p className="panel__subtitle">
              Showing {visibleRecords.length} of {records.length} {records.length === 1 ? 'record' : 'records'}
            </p>
          )}
        </div>
        {(status === 'ready' || status === 'error') && (
          <div className="panel__controls">
            {status === 'ready' && records.length > 0 && (
              <div className="filter-group" role="group" aria-label="Filter records by status">
                {filterOptions.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    className={`filter-chip${filter === option.id ? ' is-active' : ''}`}
                    aria-pressed={filter === option.id}
                    onClick={() => setFilter(option.id)}
                  >
                    <span>{option.label}</span>
                    <span className="filter-chip__count">{counts[option.id]}</span>
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              className="btn-secondary"
              onClick={reload}
            >
              <RefreshIcon />
              <span>Refresh</span>
            </button>
          </div>
        )}
      </div>

      {status === 'loading' && (
        <div className="panel__state">
          <StatusMessage>Loading records…</StatusMessage>
        </div>
      )}

      {status === 'denied' && (
        <div className="panel__state">
          <StatusMessage tone="error">You do not have access to these records.</StatusMessage>
        </div>
      )}

      {status === 'error' && (
        <div className="panel__state panel__state--stack">
          <StatusMessage tone="error">Records could not be loaded. Try again.</StatusMessage>
          <button type="button" onClick={reload}>Retry loading records</button>
        </div>
      )}

      {status === 'ready' && !records.length && (
        <div className="empty-state">
          <p className="empty-state__message">{emptyMessage}</p>
        </div>
      )}

      {status === 'ready' && records.length > 0 && !visibleRecords.length && (
        <div className="empty-state">
          <p className="empty-state__message">
            No {filter} records match the active filter.
          </p>
          <button type="button" className="btn-secondary" onClick={() => setFilter('all')}>
            Reset view
          </button>
        </div>
      )}

      {status === 'ready' && visibleRecords.length > 0 && (
        <div className="record-table-wrap">
          <table className="record-table">
            <thead>
              <tr>
                <th scope="col">Record</th>
                <th scope="col">Reference</th>
                <th scope="col">Status</th>
                {showActionColumn && <th scope="col">Action</th>}
              </tr>
            </thead>
            <tbody>
              {visibleRecords.map((record) => {
                const isReviewed = record.reviewStatus === 'reviewed';
                const actionContent = showActionColumn ? renderActions?.(record) : null;
                return (
                  <tr key={record.id}>
                    <td className="record-table__primary">
                      <span className="record-table__mobile-label">Record</span>
                      <h3 className="record-table__title">{record.summary}</h3>
                    </td>
                    <td className="record-table__ref">
                      <span className="record-table__mobile-label">Reference</span>
                      <span className="record-id">#{record.id}</span>
                    </td>
                    <td className="record-table__status">
                      <span className="record-table__mobile-label">Status</span>
                      <span className={`status-pill status-pill--${isReviewed ? 'reviewed' : 'pending'}`}>
                        {isReviewed ? 'Reviewed' : 'Pending'}
                      </span>
                    </td>
                    {showActionColumn && (
                      <td className="record-table__action">
                        <span className="record-table__mobile-label">Action</span>
                        {actionContent || (
                          <span className="record-table__done-note">
                            {isReviewed ? 'Review completed' : 'No action needed'}
                          </span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
