import defaultBookCover from "../images/great_reads_dummy.png";

const pageSize = 20;
const maxCachedPages = 40;
const cacheLifetime = 10 * 60 * 1000;
const storageKey = "great-reads.search-pages.v1";

function restoreCache() {
    try {
        return new Map(JSON.parse(sessionStorage.getItem(storageKey) || "[]"));
    } catch {
        return new Map();
    }
}

const cache = restoreCache();

export async function searchBooks(query = "", genre = "", page, signal) {
    const term = query.trim().replace(/\s+/g, " ");
    const key = JSON.stringify([term.toLowerCase(), genre, page]);
    const cached = cache.get(key);
    if (cached && cached.expires > Date.now()) return cached.result;

    const params = new URLSearchParams({
        q: genre ? `subject:"${genre}"` : term,
        fields: "key,title,author_name,cover_i,first_publish_year",
        limit: String(pageSize),
        page: String(page),
    });
    if (genre) params.set("sort", "readinglog");
    const response = await fetch(`https://openlibrary.org/search.json?${params}`, { signal });
    if (!response.ok) throw new Error(`Search failed (${response.status})`);
    const data = await response.json();
    signal.throwIfAborted();

    const books = data.docs.map(doc => ({
        openLibraryKey: doc.key,
        title: doc.title,
        author: doc.author_name?.[0] || "Unknown Author",
        firstPublishYear: doc.first_publish_year,
        cover_i: doc.cover_i,
        url: doc.cover_i ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg` : defaultBookCover,
    }));
    const total = data.numFound ?? data.num_found;
    const hasMore = total == null || data.numFoundExact === false
        ? books.length === pageSize
        : books.length > 0 && page * pageSize < total;
    const result = { books, hasMore };
    cache.delete(key);
    cache.set(key, { result, expires: Date.now() + cacheLifetime });
    if (cache.size > maxCachedPages) cache.delete(cache.keys().next().value);
    try {
        sessionStorage.setItem(storageKey, JSON.stringify([...cache]));
    } catch {
        // The in-memory cache still works when browser storage is unavailable.
    }
    return result;
}
