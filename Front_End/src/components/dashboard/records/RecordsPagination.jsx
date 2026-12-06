const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];

function RecordsPagination({
    pagination,
    disabled,
    onPageChange,
    onLimitChange
}) {
    if (!pagination || pagination.total === 0) {
        return null;
    }

    const { page, limit, total, totalPages } = pagination;

    const firstRow = Math.min((page - 1) * limit + 1, total);
    const lastRow = Math.min(page * limit, total);

    return (
        <nav className="rr-pagination" aria-label="Pagination">
            <p className="rr-pagination-info">
                Showing {firstRow}–{lastRow} of {total}
            </p>

            <div className="rr-pagination-controls">
                <label className="rr-page-size">
                    <span>Rows per page</span>
                    <select
                        value={limit}
                        onChange={function (event) {
                            onLimitChange(Number(event.target.value));
                        }}
                        disabled={disabled}
                    >
                        {PAGE_SIZE_OPTIONS.map(function (option) {
                            return (
                                <option key={option} value={option}>
                                    {option}
                                </option>
                            );
                        })}
                    </select>
                </label>

                <button
                    type="button"
                    className="admin-edit-button"
                    onClick={function () {
                        onPageChange(page - 1);
                    }}
                    disabled={disabled || page <= 1}
                >
                    Previous
                </button>

                <span className="rr-pagination-page">
                    Page {page} of {Math.max(totalPages, 1)}
                </span>

                <button
                    type="button"
                    className="admin-edit-button"
                    onClick={function () {
                        onPageChange(page + 1);
                    }}
                    disabled={disabled || page >= totalPages}
                >
                    Next
                </button>
            </div>
        </nav>
    );
}

export default RecordsPagination;