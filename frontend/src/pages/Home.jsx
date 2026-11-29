import BookCard from "../components/BookCard";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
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

function Home() {
    const [searchParams] = useSearchParams();
    const query = searchParams.get("q")?.trim() || "";
    const [result, setResult] = useState(null);

    useEffect(() => {
        if (!query) return;
        const controller = new AbortController();
        async function loadResults() {
            try {
                const books = await searchBooks(query, controller.signal);
                if (!controller.signal.aborted) setResult({ query, books });
            } catch {
                if (!controller.signal.aborted) setResult({ query, error: "Failed to fetch books. Please try again later." });
            }
        }
        loadResults();
        return () => controller.abort();
    }, [query]);

    return (
        <div className="home">
            {query && <h2>Search results for “{query}”</h2>}
            {!query ? (
                <p className="search-text">Search for books using the search bar</p>
            ) : result?.query !== query ? (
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
                <p id="paragraph-text">No books found. Try a different search.</p>
            )}
        </div>
    )
}

export default Home;
