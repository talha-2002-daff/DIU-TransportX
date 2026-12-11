// Accessible table wrapper. columns: [{ key, header, render?(row) }]; scrolls horizontally on small screens.
function DataTable({ caption, columns, rows, getRowKey, emptyMessage = "No records found." }) {
    return (
        <div className="txd-table-wrap" role="region" aria-label={caption} tabIndex={0}>
            <table className="txd-table">
                <caption className="txd-visually-hidden">{caption}</caption>
                <thead>
                    <tr>
                        {columns.map(function (column) {
                            return <th key={column.key} scope="col">{column.header}</th>;
                        })}
                    </tr>
                </thead>
                <tbody>
                    {rows.length === 0 ? (
                        <tr><td colSpan={columns.length} className="txd-table-empty">{emptyMessage}</td></tr>
                    ) : rows.map(function (row, index) {
                        return (
                            <tr key={getRowKey ? getRowKey(row) : index}>
                                {columns.map(function (column) {
                                    return <td key={column.key}>{column.render ? column.render(row) : row[column.key]}</td>;
                                })}
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}

export default DataTable;
