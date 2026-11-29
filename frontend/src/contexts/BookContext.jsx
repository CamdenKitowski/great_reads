import { createContext, useState, useEffect } from "react";
import { AuthContext } from "./AuthContext";
import { useContext } from 'react';
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';

import { authenticatedFetch } from "../api/client";
import { formatBookTitle } from '../utils/formatBookTitle';

export const BookContext = createContext();

const emptyBooks = {};

export const BookProvider = ({ children }) => {

    const { user } = useContext(AuthContext);
    const [shelf, setShelf] = useState(null);
    const [revision, setRevision] = useState(0);
    const [deletedEntryIds, setDeletedEntryIds] = useState(() => new Set());
    const [confirmation, setConfirmation] = useState(null);
    const currentShelf = shelf?.user === user ? shelf : null;
    const userBooks = currentShelf?.books ?? emptyBooks;

    useEffect(() => {
        if (!user) {
            setShelf(null);
            setDeletedEntryIds(new Set());
            return;
        }
        const controller = new AbortController();
        async function fetchUserBooks() {
            try {
                const response = await authenticatedFetch('/api/user-books', { signal: controller.signal });
                if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
                const rows = await response.json();
                const books = Object.fromEntries(rows.map(book => [book.openLibraryKey, book]));
                if (!controller.signal.aborted) setShelf({ user, books, revision });
            } catch (err) {
                if (controller.signal.aborted) return;
                console.error("Error fetching user books:", err.message);
                setShelf({ user, error: true, revision });
            }
        }
        fetchUserBooks();
        return () => controller.abort();
    }, [user, revision]);

    // Set book status
    const setBookStatus = async (book, status) => {
        if (!user) throw new Error('Sign in to save this book.');

        const response = await authenticatedFetch('/api/set-book-status', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ book, status }),
        });
        if (response.status === 401) throw new Error('Your session expired. Sign in again to save this book.');
        if (!response.ok) throw new Error('Could not save this book. Please try again.');

        const shelfName = status.charAt(0).toUpperCase() + status.slice(1);
        setConfirmation({ user, message: `Moved “${formatBookTitle(book.title)}” to ${shelfName}.` });
        setRevision(prev => prev + 1);
    };

    // Delete book
    const deleteUserBook = async (book) => {
        if (!user) throw new Error('Sign in to delete this book.');

        const response = await authenticatedFetch('/api/delete-user-book', {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ user_book_id: book.user_book_id, openLibraryKey: book.openLibraryKey }),
        });
        if (response.status === 401) throw new Error('Your session expired. Sign in again to delete this book.');
        if (!response.ok) throw new Error('Could not delete this book from your bookshelf. Please try again.');

        // A shelf read already in flight can still return the removed entry.
        setDeletedEntryIds(previous => new Set(previous).add(book.user_book_id));
        setConfirmation({ user, message: `Removed “${formatBookTitle(book.title)}” from your bookshelf.` });
    };

    const getUserBook = (openLibraryKey) => {
        const book = userBooks[openLibraryKey];
        return deletedEntryIds.has(book?.user_book_id) ? undefined : book;
    };

    const value = {
        setBookStatus,
        deleteUserBook,
        getUserBook,
        deletedEntryIds,
        shelfRevision: revision,
        shelfLoading: currentShelf?.revision !== revision,
        shelfError: currentShelf?.error
    };

    return (
        <BookContext.Provider value={value}>
            {children}
            {confirmation && confirmation.user === user && (
                <Snackbar
                    key={confirmation.message}
                    open
                    autoHideDuration={3000}
                    anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
                    onClose={(_, reason) => {
                        if (reason !== 'clickaway') setConfirmation(null);
                    }}
                >
                    <Alert severity="success" variant="filled" role="status" onClose={() => setConfirmation(null)}>
                        {confirmation.message}
                    </Alert>
                </Snackbar>
            )}
        </BookContext.Provider>
    );

};



