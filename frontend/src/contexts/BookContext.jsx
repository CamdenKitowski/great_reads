import { createContext, useState, useEffect } from "react";
import { AuthContext } from "./AuthContext";
import { useContext } from 'react';

import { authenticatedFetch } from "../api/client";

export const BookContext = createContext();

const emptyBooks = {};

export const BookProvider = ({ children }) => {

    const { user } = useContext(AuthContext);
    const [shelf, setShelf] = useState(null);
    const [revision, setRevision] = useState(0);
    const currentShelf = shelf?.user === user ? shelf : null;
    const userBooks = currentShelf?.books ?? emptyBooks;

    useEffect(() => {
        if (!user) {
            setShelf(null);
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
        if (!user) return;

        try {
            const response = await authenticatedFetch('/api/set-book-status', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    book: book,
                    status,
                }),
            });

            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }

            console.log(`Set ${book.title} to ${status} in database`);
            setRevision(prev => prev + 1);
        } catch (err) {
            console.error(`Error adding book to ${status}:`, err.message);
        }
    };

    // Delete book
    const deleteUserBook = async (book) => {
        if (!user) return;

        try {
            const response = await authenticatedFetch('/api/delete-user-book', {
                method: 'DELETE',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    book_id: book.book_id,
                    openLibraryKey: book.openLibraryKey,
                }),
            });
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }

            console.log(`Removed ${book.title} in database`);
            setRevision(prev => prev + 1);
        } catch (err) {
            console.error(`Error removing ${book.title}:`, err.message);
        }
    };

    const getBookStatus = (openLibraryKey) => userBooks[openLibraryKey]?.status;

    const value = {
        setBookStatus,
        deleteUserBook,
        getBookStatus,
        shelfLoading: currentShelf?.revision !== revision,
        shelfError: currentShelf?.error,
        userBooks
    };

    return (
        <BookContext.Provider value={value}>
            {children}
        </BookContext.Provider>
    );

};



