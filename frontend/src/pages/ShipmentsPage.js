import React, { useCallback, useEffect, useState } from 'react';
import ShipmentsTable from '../components/ShipmentsTable';
import ShipmentFilters from '../components/ShipmentFilters';
import LoadingSpinner from '../components/LoadingSpinner';
import PaginationControls from '../components/PaginationControls';
import api from '../services/api';

const PAGE_SIZE = 25;
const EMPTY_PAGE = { items: [], total: 0, page: 1, limit: PAGE_SIZE };

function ShipmentsPage() {
  const [query, setQuery] = useState({ status: '', page: 1 });
  const [result, setResult] = useState(EMPTY_PAGE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    const { status, page } = query;

    async function fetchPage() {
      try {
        const { data } = await api.get('/shipments', {
          params: { page, limit: PAGE_SIZE, status: status || undefined },
          signal: controller.signal
        });
        if (!controller.signal.aborted) setResult(data);
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err.response?.data?.error || 'Failed to load shipments.');
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    fetchPage();
    return () => controller.abort();
  }, [query]);

  const requestPage = useCallback((page, status) => {
    setError(null);
    setLoading(true);
    setQuery({ status, page });
  }, []);

  const changeStatus = useCallback(status => {
    // Only keep the previous rows visible when navigating within the same filter.
    setResult(EMPTY_PAGE);
    requestPage(1, status);
  }, [requestPage]);

  return (
    <div>
      <h2>Shipments</h2>
      <ShipmentFilters status={query.status} onStatusChange={changeStatus} />
      <div style={{ minHeight: '1.75rem' }} role="status">
        {loading && <LoadingSpinner />}
        {error && (
          <div role="alert">
            {error} <button onClick={() => requestPage(query.page, query.status)}>Retry</button>
          </div>
        )}
        {!loading && !error && !result.items.length && 'No shipments found.'}
      </div>
      <div aria-busy={loading}>
        <ShipmentsTable shipments={result.items} />
        <PaginationControls
          page={result.page}
          total={result.total}
          limit={result.limit}
          disabled={loading}
          onPageChange={page => requestPage(page, query.status)}
        />
      </div>
    </div>
  );
}

export default ShipmentsPage;
