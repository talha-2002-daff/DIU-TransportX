// Page banner over the DIU campus photograph (WebP with JPEG fallback, navy overlay for contrast).
// "meta" renders chips under the description; "actions" renders buttons.
function DashboardPhotoBanner({ eyebrow, title, description, meta, actions }) {
    return (
        <section className="txd-banner" aria-labelledby="txd-banner-title">
            <div className="txd-banner-content">
                {eyebrow && <p className="txd-banner-eyebrow">{eyebrow}</p>}
                <h1 id="txd-banner-title" className="txd-banner-title" tabIndex={-1}>{title}</h1>
                {description && <p className="txd-banner-description">{description}</p>}
                {meta && <div className="txd-banner-meta">{meta}</div>}
                {actions && <div className="txd-banner-actions">{actions}</div>}
            </div>
        </section>
    );
}

export default DashboardPhotoBanner;
