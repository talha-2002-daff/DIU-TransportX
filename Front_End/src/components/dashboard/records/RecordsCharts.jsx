import { formatDate } from "./recordFormatters.js";

function getMaxValue(items) {
    return items.reduce(function (max, item) {
        return item.value > max ? item.value : max;
    }, 0);
}

function getPercent(value, max) {
    return max > 0 ? Math.round((value / max) * 1000) / 10 : 0;
}

function HorizontalBarChart({ title, items, unit }) {
    const max = getMaxValue(items);

    return (
        <div className="rr-chart">
            <h4 className="rr-chart-title">{title}</h4>

            <ul className="rr-hbar-list">
                {items.map(function (item) {
                    return (
                        <li key={item.key} className="rr-hbar-row">
                            <div className="rr-hbar-label">
                                <strong>{item.label}</strong>
                                {item.detail && <span>{item.detail}</span>}
                            </div>

                            <div className="rr-hbar-track" aria-hidden="true">
                                <div
                                    className="rr-hbar-fill"
                                    style={{
                                        width:
                                            getPercent(item.value, max) + "%"
                                    }}
                                />
                            </div>

                            <div className="rr-hbar-value">
                                {item.value}
                                <span> {unit}</span>
                            </div>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}

function DailyBarChart({ days }) {
    const max = getMaxValue(
        days.map(function (day) {
            return { value: day.boardings };
        })
    );

    const first = days[0];
    const last = days[days.length - 1];

    return (
        <div className="rr-chart">
            <h4 className="rr-chart-title">Student boardings by travel date</h4>

            <div
                className="rr-dchart-bars"
                role="img"
                aria-label={
                    "Bar chart of student boardings per travel date, from " +
                    formatDate(first.date) +
                    " to " +
                    formatDate(last.date) +
                    ". Exact values are in the table below."
                }
            >
                {days.map(function (day) {
                    return (
                        <div
                            key={day.date}
                            className="rr-dchart-col"
                            title={
                                formatDate(day.date) +
                                ": " +
                                day.boardings +
                                (day.boardings === 1
                                    ? " boarding"
                                    : " boardings")
                            }
                        >
                            <div
                                className={
                                    day.boardings > 0
                                        ? "rr-dchart-bar"
                                        : "rr-dchart-bar rr-dchart-bar-zero"
                                }
                                style={{
                                    height:
                                        day.boardings > 0
                                            ? Math.max(
                                                  getPercent(
                                                      day.boardings,
                                                      max
                                                  ),
                                                  3
                                              ) + "%"
                                            : undefined
                                }}
                            />
                        </div>
                    );
                })}
            </div>

            <div className="rr-dchart-axis">
                <span>{formatDate(first.date)}</span>
                <span>Peak: {max}</span>
                <span>{formatDate(last.date)}</span>
            </div>

            <details className="rr-details">
                <summary>View daily figures as a table</summary>

                <div className="table-wrapper">
                    <table className="admin-table">
                        <thead>
                            <tr>
                                <th>Travel date</th>
                                <th>Trips</th>
                                <th>Trips with boardings</th>
                                <th>Student boardings</th>
                            </tr>
                        </thead>

                        <tbody>
                            {days.map(function (day) {
                                return (
                                    <tr key={day.date}>
                                        <td className="rr-nowrap">
                                            {formatDate(day.date)}
                                        </td>
                                        <td>{day.trips}</td>
                                        <td>{day.tripsWithBoardings}</td>
                                        <td className="rr-count-cell">
                                            {day.boardings}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </details>
        </div>
    );
}

export { HorizontalBarChart, DailyBarChart };