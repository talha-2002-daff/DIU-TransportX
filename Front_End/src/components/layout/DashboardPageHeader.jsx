// Plain page header (no photograph): eyebrow, h1, description and actions.
function DashboardPageHeader({ eyebrow, title, description, actions }) {
    return (
        <header className="txd-page-header">
            <div className="txd-page-header-text">
                {eyebrow && <p className="txd-eyebrow">{eyebrow}</p>}
                <h1 className="txd-page-title" tabIndex={-1}>{title}</h1>
                {description && <p className="txd-page-description">{description}</p>}
            </div>
            {actions && <div className="txd-page-header-actions">{actions}</div>}
        </header>
    );
}

export default DashboardPageHeader;
