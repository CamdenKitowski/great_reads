import { useContext, useState, useEffect } from "react";
import { AuthContext } from "../contexts/AuthContext";
import { BookContext } from "../contexts/BookContext";
import { Link, useParams } from "react-router-dom";
import "../css/Bookshelf.css";
import { authenticatedFetch } from "../api/client";
import BookCard from "../components/BookCard";


function Bookshelf() {
    
    const { status } = useParams();
    const [booksOnBookshelf, setBooksOnBookshelf] = useState(null);
    const [error, setError] = useState(null);
    const { user, restoringSession } = useContext(AuthContext);
    const { userBooks } = useContext(BookContext);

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
    }, [status, user, userBooks]);

    if (restoringSession) return <p>Loading bookshelf…</p>;
    if (!user) return <p><Link to="/">Sign in</Link> to see your bookshelf.</p>;
    if (error === 'session') return <p role="alert">Your session expired. <Link to="/">Sign in again</Link>.</p>;
    if (error) return <p role="alert">Could not load this bookshelf. Please try again.</p>;
    if (!booksOnBookshelf) return <p>Loading bookshelf…</p>;

    if (booksOnBookshelf.length > 0) {
        return (
            <div id="bookshelf">
                <h2 id="title-status">{status.charAt(0).toUpperCase() + status.slice(1)}</h2>
                <div className="books-grid">
                    {booksOnBookshelf.map((book) => (
                        <BookCard book={book} key={book.openLibraryKey} />
                    ))}
                </div>
            </div>
        )
    }


    return (
        <p>No books in {status} yet.</p>
    ) 

}

export default Bookshelf;