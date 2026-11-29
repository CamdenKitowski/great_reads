import "../css/LoadingState.css";

export default function LoadingState({ children, compact = false }) {
    return (
        <span className={compact ? "loading-state loading-state--compact" : "loading-state"} role="status">
            <span className="loading-shelf" aria-hidden="true">
                <i /><i /><i /><i />
            </span>
            {children}
        </span>
    );
}
