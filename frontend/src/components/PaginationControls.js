import React from 'react';

function PaginationControls({ page, total, limit, disabled, onPageChange }) {
  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div style={{ marginTop: '1rem' }}>
      <button
        onClick={() => onPageChange(page - 1)}
        disabled={disabled || page <= 1}
      >
        Prev
      </button>
      <span style={{ margin: '0 0.5rem' }}>
        Page {page} of {totalPages}
      </span>
      <button
        onClick={() => onPageChange(page + 1)}
        disabled={disabled || page >= totalPages}
      >
        Next
      </button>
    </div>
  );
}

export default PaginationControls;
