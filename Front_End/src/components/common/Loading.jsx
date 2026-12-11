import DashboardState from "./DashboardState.jsx";

function Loading({ message = "Loading..." }) {
    return <DashboardState variant="loading" title={message} />;
}

export default Loading;
