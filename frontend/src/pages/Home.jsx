import BookCard from "../components/BookCard";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { searchBooks } from "../api/bookSearch";
import "../css/Home.css";

const genres = ["fantasy", "science fiction", "mystery", "romance", "historical fiction", "biography", "horror", "adventure"];

function pickGenre(current) {
    const choices = genres.filter(genre => genre !== current);
    return choices[Math.floor(Math.random() * choices.length)];
}

function BookResults({ query, genre }) {
    const [books, setBooks] = useState([]);
    const [page, setPage] = useState(0);
    const [hasMore, setHasMore] = useState(false);
    const [status, setStatus] = useState("loading");
    const activeRequest = useRef(null);

    const loadPage = useCallback(async (nextPage) => {
        activeRequest.current?.abort();
        const controller = new AbortController();
        activeRequest.current = controller;
        setStatus("loading");
        try {
            const result = await searchBooks(query, genre, nextPage, controller.signal);
            if (controller.signal.aborted) return;
            setBooks(previous => {
                if (nextPage === 1) return result.books;
                const seen = new Set(previous.map(book => book.openLibraryKey));
                return previous.concat(result.books.filter(book => !seen.has(book.openLibraryKey)));
            });
            setPage(nextPage);
            setHasMore(result.hasMore);
            setStatus("ready");
        } catch {
            if (!controller.signal.aborted) setStatus("error");
        }
    }, [query, genre]);

    useEffect(() => {
        loadPage(1);
        return () => activeRequest.current?.abort();
    }, [loadPage]);

    if (status === "loading" && page === 0) {
        return <p className="search-text" role="status">{genre ? "Loading popular books…" : "Searching…"}</p>;
    }
    if (status === "ready" && !books.length) {
        return <p id="paragraph-text" role="status">
            {genre ? "No books found. Try another genre." : "No matches. Try a different title or author."}
        </p>;
    }

    return (
        <>
            {books.length > 0 && (
                <div className="books-grid">
                    {books.map(book => <BookCard book={book} key={book.openLibraryKey} />)}
                </div>
            )}
            <div className="search-text">
                {status === "error" && <p role="alert">Could not load books. Please try again.</p>}
                {(hasMore || status === "error") && (
                    <button type="button" disabled={status === "loading"} onClick={() => loadPage(page + 1)}>
                        {status === "error" ? "Try again" : "Load more"}
                    </button>
                )}
                {status === "loading" && <p role="status">Loading more books…</p>}
            </div>
        </>
    );
}

function PopularBooks() {
    const [genre, setGenre] = useState(() => pickGenre());
    return (
        <section aria-labelledby="popular-heading">
            <div className="discovery-header">
                <h2 id="popular-heading">Popular in {genre}</h2>
                <button type="button" onClick={() => setGenre(pickGenre(genre))}>Try another genre</button>
            </div>
            <BookResults key={genre} genre={genre} />
        </section>
    );
}

function Home() {
    const location = useLocation();
    const [searchParams] = useSearchParams();
    const query = searchParams.get("q")?.trim() || "";
    return (
        <div className="home">
            {query ? (
                <>
                    <h2>Search results for “{query}”</h2>
                    <BookResults key={location.key} query={query} />
                </>
            ) : <PopularBooks />}
        </div>
    );
}

export default Home;
