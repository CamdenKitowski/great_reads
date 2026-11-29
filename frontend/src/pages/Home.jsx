import BookCard from "../components/BookCard";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import defaultBookCover from "../images/great_reads_dummy.png";
import "../css/Home.css";

const genres = ["fantasy", "science fiction", "mystery", "romance", "historical fiction", "biography", "horror", "adventure"];

function pickGenre(current) {
    const choices = genres.filter(genre => genre !== current);
    return choices[Math.floor(Math.random() * choices.length)];
}

async function searchBooks(query, genre, signal) {
    const params = new URLSearchParams({
        q: genre ? `subject:"${genre}"` : query,
        limit: "20",
        fields: "key,title,author_name,cover_i",
    });
    if (genre) params.set("sort", "readinglog");
    const response = await fetch(`https://openlibrary.org/search.json?${params}`, { signal });
    if (!response.ok) throw new Error(`Search failed (${response.status})`);
    const data = await response.json();
    return data.docs.map((doc) => ({
        openLibraryKey: doc.key,
        title: doc.title,
        author: doc.author_name?.[0] || "Unknown Author",
        cover_i: doc.cover_i,
        url: doc.cover_i ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg` : defaultBookCover,
    }));
}

function BookResults({ query, genre }) {
    const [result, setResult] = useState(null);

    useEffect(() => {
        const controller = new AbortController();
        async function loadResults() {
            try {
                const books = await searchBooks(query, genre, controller.signal);
                if (!controller.signal.aborted) setResult({ books });
            } catch {
                if (!controller.signal.aborted) setResult({ error: "Failed to fetch books. Please try again later." });
            }
        }
        loadResults();
        return () => controller.abort();
    }, [query, genre]);

    if (!result) return <p className="search-text" role="status">{genre ? "Loading popular books…" : "Searching…"}</p>;
    if (result.error) return <p role="alert">{result.error}</p>;
    if (!result.books.length) {
        return <p id="paragraph-text" role="status">
            {genre ? "No books found. Try another genre." : "No matches. Try a different title or author."}
        </p>;
    }

    return (
        <div className="books-grid">
            {result.books.map(book => <BookCard book={book} key={book.openLibraryKey} />)}
        </div>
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
    const [searchParams] = useSearchParams();
    const query = searchParams.get("q")?.trim() || "";
    return (
        <div className="home">
            {query ? (
                <>
                    <h2>Search results for “{query}”</h2>
                    <BookResults key={query} query={query} />
                </>
            ) : <PopularBooks />}
        </div>
    );
}

export default Home;
