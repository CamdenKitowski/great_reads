import { useContext, useState, useEffect } from "react";
import { AuthContext } from "../contexts/AuthContext";
import { BookContext } from "../contexts/BookContext";
import { Link, useParams } from "react-router-dom";
import "../css/Bookshelf.css";
import { authenticatedFetch } from "../api/client";
import BookCard from "../components/BookCard";
import LoadingState from "../components/LoadingState";


function Bookshelf() {
    
    const { status } = useParams();
    const [booksOnBookshelf, setBooksOnBookshelf] = useState(null);
    const [error, setError] = useState(null);
    const { user, restoringSession } = useContext(AuthContext);
    const { shelfRevision, deletedEntryIds } = useContext(BookContext);

    useEffect(() => {
        let active = true;
        setBooksOnBookshelf(null);
        setError(null);
        if (!user) return;

        const fetchBooksOnBookshelf = async () => {
            try {
                const response = await authenticatedFetch(`/api/books-by-status?status=${encodeURIComponent(status)}`);
                if (!response.ok) {
                    if (active) setError(response.status === 401 ? 'session' : 'load');
                    return;
                }
                const data = await response.json();
                if (active) setBooksOnBookshelf(data);
            } catch {
                if (active) setError('load');
            }
        };
        fetchBooksOnBookshelf();
        return () => { active = false; };
    }, [status, user, shelfRevision]);

    if (restoringSession || (user && !error && !booksOnBookshelf)) {
        return <LoadingState>Opening your bookshelf…</LoadingState>;
    }
    if (!user) return <p><Link to="/">Sign in</Link> to see your bookshelf.</p>;
    if (error === 'session') return <p role="alert">Your session expired. <Link to="/">Sign in again</Link>.</p>;
    if (error) return <p role="alert">Could not load this bookshelf. Please try again.</p>;

    const visibleBooks = booksOnBookshelf.filter(book => !deletedEntryIds.has(book.user_book_id));
    return (
        <div id="bookshelf">
            <h2 className="shelf-heading">{status}</h2>
            {visibleBooks.length > 0 ? (
                <div className="books-grid">
                    {visibleBooks.map((book) => (
                        <BookCard book={book} key={book.user_book_id} />
                    ))}
                </div>
            ) : <p>No books in {status} yet.</p>}
        </div>
    );

}

export default Bookshelf;
