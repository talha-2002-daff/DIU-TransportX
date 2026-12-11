// Card-style content section with an accessible heading.
function Section({ id, title, description, actions, headingLevel = 2, children, className = "" }) {
    const Heading = `h${headingLevel}`;
    const headingId = id ? `${id}-title` : undefined;

    return (
        <section id={id} className={`txd-section ${className}`.trim()} aria-labelledby={headingId}>
            {(title || actions) && (
                <div className="txd-section-header">
                    <div>
                        {title && <Heading id={headingId} className="txd-section-title">{title}</Heading>}
                        {description && <p className="txd-section-description">{description}</p>}
                    </div>
                    {actions && <div className="txd-section-actions">{actions}</div>}
                </div>
            )}
            {children}
        </section>
    );
}

export default Section;
