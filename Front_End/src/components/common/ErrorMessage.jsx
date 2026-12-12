import DashboardState from "./DashboardState.jsx";

function ErrorMessage({ title = "Something went wrong", message, action }) {
    return <DashboardState variant="error" title={title} message={message} action={action} />;
}

export default ErrorMessage;
