import { useEffect, useRef, useState } from "react";
import Button from "../common/Button.jsx";
import DashboardFeedback from "../common/DashboardFeedback.jsx";
import Icon from "../common/Icon.jsx";
import StatusBadge from "../common/StatusBadge.jsx";
import { useConfirm } from "../common/useConfirm.js";
import {
    DIRECTIONS,
    DIRECTION_LABELS,
    STOP_FUNCTIONS,
    addStopToDirection,
    createStop,
    validateDraft
} from "../../utils/routeStops.js";
import "../../styles/route-stops.css";

const DIRECTION_HELP = {
    to_diu: "Travelling towards campus. DIU is the last stop.",
    from_diu: "Travelling away from campus. DIU is the first stop."
};

function getStopLabel(stop, index) {
    return stop.name.trim() || `Unnamed stop ${index + 1}`;
}

function ProblemList({ problems }) {
    if (problems.length === 0) return null;

    return (
        <DashboardFeedback tone="error">
            <ul className="route-stops-problems">
                {problems.map(function (problem, index) {
                    return <li key={index}>{problem.message}</li>;
                })}
            </ul>
        </DashboardFeedback>
    );
}

// The ordered stops of one direction. entries is null until it is set up.
function DirectionEditor({ direction, entries, stops, problems, onChange, onRemove, announce }) {
    const [selectedRef, setSelectedRef] = useState("");
    const headingRef = useRef(null);
    const label = DIRECTION_LABELS[direction];
    const headingId = `route-stops-${direction}`;
    const selectId = `${headingId}-add`;

    const heading = (
        <div>
            <h4 id={headingId} ref={headingRef} tabIndex={-1}>{label}</h4>
            <p className="route-stops-help">{DIRECTION_HELP[direction]}</p>
        </div>
    );

    if (entries === null) {
        return (
            <section className="route-stops-direction" aria-labelledby={headingId}>
                <div className="route-stops-direction-header">{heading}</div>
                <div className="route-stops-empty">
                    <p>This direction is not set up.</p>
                    <Button
                        variant="secondary"
                        size="sm"
                        onClick={function () {
                            onChange([]);
                            headingRef.current?.focus();
                        }}
                    >
                        Set up {label}
                    </Button>
                </div>
            </section>
        );
    }

    const stopsByRef = new Map(stops.map(function (stop, index) {
        return [stop.ref, { ...stop, label: getStopLabel(stop, index) }];
    }));

    const usedRefs = new Set(entries.map(function (entry) {
        return entry.ref;
    }));

    const availableStops = stops.filter(function (stop) {
        return stop.name.trim() && !usedRefs.has(stop.ref);
    });

    const selectedStop = availableStops.find(function (stop) {
        return stop.ref === selectedRef;
    });

    const campusRef = stops.find(function (stop) {
        return stop.isCampus;
    })?.ref;

    function handleAdd() {
        onChange(addStopToDirection(direction, entries, selectedStop, campusRef));
        setSelectedRef("");
        announce(`${selectedStop.name.trim()} added to ${label}.`);
        // The button is disabled again until another stop is chosen.
        document.getElementById(selectId)?.focus();
    }

    function handleMove(index, offset, name) {
        const target = index + offset;

        if (target < 0 || target >= entries.length) return;

        const next = [...entries];
        [next[index], next[target]] = [next[target], next[index]];
        onChange(next);
        announce(`${name} moved to position ${target + 1} of ${entries.length}.`);
    }

    return (
        <section className="route-stops-direction" aria-labelledby={headingId}>
            <div className="route-stops-direction-header">
                {heading}
                <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Remove direction ${label}`}
                    onClick={async function () {
                        if (await onRemove()) headingRef.current?.focus();
                    }}
                >
                    Remove direction
                </Button>
            </div>

            {entries.length === 0 ? (
                <p className="route-stops-empty">No stops yet. Add them in travel order.</p>
            ) : (
                <ol className="route-stops-sequence">
                    {entries.map(function (entry, index) {
                        const stop = stopsByRef.get(entry.ref);
                        const name = stop?.label || "Unknown stop";
                        const isFirst = index === 0;
                        const isLast = index === entries.length - 1;

                        return (
                            <li key={entry.ref} className={stop?.isCampus ? "is-campus" : undefined}>
                                <span className="route-stops-number" aria-hidden="true">{index + 1}</span>

                                <div className="route-stops-name">
                                    <strong>{name}</strong>
                                    {stop?.isCampus && <StatusBadge tone="success">DIU campus</StatusBadge>}
                                    {isFirst && <span className="route-stops-end">First stop</span>}
                                    {isLast && !isFirst && <span className="route-stops-end">Last stop</span>}
                                </div>

                                <select
                                    aria-label={`Pickup or drop-off at ${name}, ${label}`}
                                    value={entry.stopFunction}
                                    onChange={function (event) {
                                        onChange(entries.map(function (item) {
                                            return item === entry
                                                ? { ...item, stopFunction: event.target.value }
                                                : item;
                                        }));
                                    }}
                                >
                                    {STOP_FUNCTIONS.map(function (option) {
                                        return (
                                            <option key={option.value} value={option.value}>
                                                {option.label}
                                            </option>
                                        );
                                    })}
                                </select>

                                {/* aria-disabled, not disabled: keeps keyboard focus when a stop reaches an end. */}
                                <div className="route-stops-row-actions">
                                    <button
                                        type="button"
                                        className="route-stops-icon-btn"
                                        aria-label={`Move ${name} up, ${label}`}
                                        aria-disabled={isFirst}
                                        onClick={function () { handleMove(index, -1, name); }}
                                    >
                                        <span aria-hidden="true">↑</span>
                                    </button>
                                    <button
                                        type="button"
                                        className="route-stops-icon-btn"
                                        aria-label={`Move ${name} down, ${label}`}
                                        aria-disabled={isLast}
                                        onClick={function () { handleMove(index, 1, name); }}
                                    >
                                        <span aria-hidden="true">↓</span>
                                    </button>
                                    <button
                                        type="button"
                                        className="route-stops-icon-btn route-stops-icon-btn--remove"
                                        aria-label={`Remove ${name} from ${label}`}
                                        onClick={function () {
                                            onChange(entries.filter(function (item) {
                                                return item !== entry;
                                            }));
                                            announce(`${name} removed from ${label}. It is still in the route's stop list.`);
                                            headingRef.current?.focus();
                                        }}
                                    >
                                        <Icon name="close" size={16} />
                                    </button>
                                </div>
                            </li>
                        );
                    })}
                </ol>
            )}

            <div className="route-stops-add">
                <label htmlFor={selectId}>{label}: add a stop</label>
                <div>
                    <select
                        id={selectId}
                        value={selectedStop ? selectedRef : ""}
                        onChange={function (event) { setSelectedRef(event.target.value); }}
                    >
                        <option value="">
                            {availableStops.length === 0 ? "No other named stops" : "Choose a stop"}
                        </option>
                        {availableStops.map(function (stop) {
                            return (
                                <option key={stop.ref} value={stop.ref}>
                                    {stop.name.trim()}{stop.isCampus ? " (DIU campus)" : ""}
                                </option>
                            );
                        })}
                    </select>
                    <Button variant="secondary" size="sm" disabled={!selectedStop} onClick={handleAdd}>
                        Add
                    </Button>
                </div>
                {direction === "to_diu" && (
                    <p className="route-stops-help">
                        While DIU is last, new stops are added just before it.
                    </p>
                )}
            </div>

            <ProblemList problems={problems} />
        </section>
    );
}

// Edits one draft (see utils/routeStops.js). The parent owns the draft and saves it.
function RouteStopEditor({ draft, onChange, showProblems }) {
    const confirm = useConfirm();
    const [announcement, setAnnouncement] = useState("");
    const [addedRef, setAddedRef] = useState(null);
    const stopsHeadingRef = useRef(null);
    const addedInputRef = useRef(null);

    const problems = validateDraft(draft);

    function getProblems(area) {
        // A direction is checked as soon as it has an order; the rest waits for a save attempt.
        const hasOrder = draft.directions[area]?.length >= 2;

        return showProblems || hasOrder
            ? problems.filter(function (problem) { return problem.area === area; })
            : [];
    }

    const stopProblems = getProblems("stops");

    useEffect(function () {
        if (addedRef) addedInputRef.current?.focus();
    }, [addedRef]);

    function updateStops(update) {
        onChange({ ...draft, stops: draft.stops.map(update) });
    }

    function updateDirection(direction, entries) {
        onChange({
            ...draft,
            directions: { ...draft.directions, [direction]: entries }
        });
    }

    function handleAddStop() {
        const stop = createStop();
        onChange({ ...draft, stops: [...draft.stops, stop] });
        setAddedRef(stop.ref);
    }

    async function handleRemoveStop(stop, name) {
        const usedIn = DIRECTIONS.filter(function (direction) {
            return draft.directions[direction]?.some(function (entry) {
                return entry.ref === stop.ref;
            });
        });

        if (usedIn.length > 0) {
            const labels = usedIn.map(function (direction) {
                return DIRECTION_LABELS[direction];
            }).join(" and ");

            const confirmed = await confirm({
                title: "Remove stop",
                message: `${name} is used in ${labels}. Remove it from the route and from ${labels}?`,
                confirmLabel: "Remove stop",
                tone: "danger"
            });

            if (!confirmed) return;
        }

        const directions = { ...draft.directions };

        for (const direction of usedIn) {
            directions[direction] = directions[direction].filter(function (entry) {
                return entry.ref !== stop.ref;
            });
        }

        onChange({
            stops: draft.stops.filter(function (item) { return item.ref !== stop.ref; }),
            directions
        });
        setAnnouncement(`${name} removed from the route.`);
        stopsHeadingRef.current?.focus();
    }

    async function handleRemoveDirection(direction) {
        if (draft.directions[direction].length > 0) {
            const label = DIRECTION_LABELS[direction];

            const confirmed = await confirm({
                title: `Remove ${label}`,
                message: `Remove the ${label} stop order? The stops stay in the route's stop list.`,
                confirmLabel: "Remove direction",
                tone: "danger"
            });

            if (!confirmed) return false;
        }

        updateDirection(direction, null);
        return true;
    }

    return (
        <div className="route-stops">
            <section aria-labelledby="route-stops-list">
                <h4 id="route-stops-list" ref={stopsHeadingRef} tabIndex={-1}>1. Stops on this route</h4>
                <p className="route-stops-help">
                    Add each physical stop once, including DIU, and mark which one is the campus.
                    The travel order is set separately below.
                </p>

                {draft.stops.length === 0 ? (
                    <p className="route-stops-empty">No stops added yet.</p>
                ) : (
                    <ul className="route-stops-list">
                        {draft.stops.map(function (stop, index) {
                            const name = getStopLabel(stop, index);

                            return (
                                <li key={stop.ref} className={stop.isCampus ? "is-campus" : undefined}>
                                    <input
                                        type="text"
                                        ref={stop.ref === addedRef ? addedInputRef : undefined}
                                        aria-label={`Name of stop ${index + 1}`}
                                        aria-invalid={stopProblems.some(function (problem) {
                                            return problem.ref === stop.ref;
                                        }) || undefined}
                                        placeholder="Stop name"
                                        value={stop.name}
                                        onChange={function (event) {
                                            const value = event.target.value;

                                            updateStops(function (item) {
                                                return item.ref === stop.ref
                                                    ? { ...item, name: value }
                                                    : item;
                                            });
                                        }}
                                        onKeyDown={function (event) {
                                            // Enter must not save the whole route while typing stops.
                                            if (event.key === "Enter") event.preventDefault();
                                        }}
                                    />

                                    <label className="route-stops-campus">
                                        <input
                                            type="radio"
                                            name="routeCampusStop"
                                            checked={stop.isCampus}
                                            onChange={function () {
                                                updateStops(function (item) {
                                                    return { ...item, isCampus: item.ref === stop.ref };
                                                });
                                            }}
                                        />
                                        <span>
                                            DIU campus<span className="txd-visually-hidden">: {name}</span>
                                        </span>
                                    </label>

                                    <button
                                        type="button"
                                        className="route-stops-icon-btn route-stops-icon-btn--remove"
                                        aria-label={`Remove ${name} from the route`}
                                        onClick={function () { handleRemoveStop(stop, name); }}
                                    >
                                        <Icon name="close" size={16} />
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                )}

                <Button variant="secondary" size="sm" onClick={handleAddStop}>Add stop</Button>
                <ProblemList problems={stopProblems} />
            </section>

            <section aria-labelledby="route-stops-order">
                <h4 id="route-stops-order">2. Travel order</h4>
                <p className="route-stops-help">
                    Each direction has its own stops and order. Set up one or both.
                </p>

                <div className="route-stops-directions">
                    {DIRECTIONS.map(function (direction) {
                        return (
                            <DirectionEditor
                                key={direction}
                                direction={direction}
                                entries={draft.directions[direction]}
                                stops={draft.stops}
                                problems={getProblems(direction)}
                                announce={setAnnouncement}
                                onChange={function (entries) { updateDirection(direction, entries); }}
                                onRemove={function () { return handleRemoveDirection(direction); }}
                            />
                        );
                    })}
                </div>

                <ProblemList problems={getProblems("directions")} />
            </section>

            <p className="txd-visually-hidden" role="status">{announcement}</p>
        </div>
    );
}

export default RouteStopEditor;
