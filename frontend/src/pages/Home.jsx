import BookCard from "../components/BookCard";
import { useContext, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AuthContext } from "../contexts/AuthContext";
import { BookContext } from "../contexts/BookContext";
import defaultBookCover from "../images/great_reads_dummy.png";
import "../css/Home.css";

async function searchBooks(query, signal) {
    const encodedQuery = encodeURIComponent(query);
    const response = await fetch(`https://openlibrary.org/search.json?q=title:${encodedQuery}+OR+author:${encodedQuery}`, { signal });
    if (!response.ok) throw new Error(`Search failed (${response.status})`);
    const data = await response.json();
    return data.docs.slice(0, 20).map((doc) => ({
        openLibraryKey: doc.key,
        title: doc.title,
        author: doc.author_name?.[0] || "Unknown Author",
        cover_i: doc.cover_i,
        url: doc.cover_i ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg` : defaultBookCover,
    }));
}

function ReadingShelf() {
    const { user, restoringSession } = useContext(AuthContext);
    const { userBooks, shelfLoading, shelfError } = useContext(BookContext);
    if (restoringSession || (user && shelfLoading)) return <p role="status">Loading bookshelf…</p>;
    if (!user) return <p className="search-text">Search for books using the search bar</p>;
    if (shelfError) return <p role="alert">Could not load your bookshelf. Please try again later.</p>;

    function focusSearch(event) {
        event.preventDefault();
        document.getElementById("book-search")?.focus();
    }

    const books = Object.values(userBooks);
    if (!books.length) {
        return <h2><a href="#book-search" onClick={focusSearch}>Find your first book</a></h2>;
    }

    const reading = books.filter(book => book.status === "reading");
    return (
        <section aria-labelledby="reading-heading">
            <h2 id="reading-heading">Currently reading</h2>
            {reading.length ? (
                <ul className="reading-list">
                    {reading.map(book => {
                        const url = book.cover_i ? `https://covers.openlibrary.org/b/id/${book.cover_i}-M.jpg` : defaultBookCover;
                        return (
                            <li key={book.openLibraryKey}>
                                <img src={url} alt="" width="64" height="96" loading="lazy" />
                                <div>
                                    <h3>{book.title}</h3>
                                    <p>{book.author}</p>
                                    <Link to={`/notes/${book.user_book_id}`} state={{ book: { ...book, url } }}
                                        aria-label={`Continue notes for ${book.title}`}>Continue notes</Link>
                                </div>
                            </li>
                        );
                    })}
                </ul>
            ) : (
                <p className="reading-empty">No books marked as reading. {
                    books.some(book => book.status === "wishlist")
                        ? <Link to="/bookshelf/wishlist">Open your wishlist</Link>
                        : <a href="#book-search" onClick={focusSearch}>Find a book to read</a>
                }</p>
            )}
        </section>
    );
}

function SearchResults({ query }) {
    const [result, setResult] = useState(null);

    useEffect(() => {
        const controller = new AbortController();
        async function loadResults() {
            try {
                const books = await searchBooks(query, controller.signal);
                if (!controller.signal.aborted) setResult({ books });
            } catch {
                if (!controller.signal.aborted) setResult({ error: "Failed to fetch books. Please try again later." });
            }
        }
        loadResults();
        return () => controller.abort();
    }, [query]);

    return (
        <>
            <h2>Search results for “{query}”</h2>
            {!result ? (
                <p className="search-text" role="status">Searching…</p>
            ) : result.error ? (
                <p role="alert">{result.error}</p>
            ) : result.books.length > 0 ? (
                <div className="books-grid">
                    {result.books.map((book) => (
                        <BookCard book={book} key={book.openLibraryKey} />
                    ))}
                </div>
            ): (
                <p id="paragraph-text" role="status">No matches. Try a different title or author.</p>
            )}
        </>
    );
}

function Home() {
    const [searchParams] = useSearchParams();
    const query = searchParams.get("q")?.trim() || "";
    return (
        <div className="home">
            {query ? <SearchResults key={query} query={query} /> : <ReadingShelf />}
        </div>
    );
}

export default Home;
