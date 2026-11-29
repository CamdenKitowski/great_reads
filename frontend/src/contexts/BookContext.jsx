import { createContext, useState, useEffect } from "react";
import { AuthContext } from "./AuthContext";
import { useContext } from 'react';

import { authenticatedFetch } from "../api/client";

export const BookContext = createContext();

export const BookProvider = ({ children }) => {

    const { user } = useContext(AuthContext);
    const [userBooks, setUserBooks] = useState({}); // for status 

    // fetch books -- this is for tracking status
    useEffect(() => {
        let active = true;
        const fetchUserBooks = async () => {
            if (!user) {
                setUserBooks({});
                return;
            }

            try {
                const response = await authenticatedFetch('/api/user-books');
                if (!response.ok) {
                    throw new Error(`HTTP error! status: ${response.status}`);
                }
                const data = await response.json();

                if (!active) return;

                // Transform array to map
                const userBooksMap = {};
                data.forEach((item) => {
                    if (item.openLibraryKey) {
                        // maps key to status
                        userBooksMap[item.openLibraryKey] = item.status;
                    }
                });
                setUserBooks(userBooksMap);
            } catch (err) {
                if (!active) return;
                console.error("Error fetching user books:", err.message);
                setUserBooks({});
            }
        };
        fetchUserBooks();
        return () => { active = false; };
    }, [user]);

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
            setUserBooks((prev) => ({
                ...prev,
                [book.openLibraryKey]: status,
            }));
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
            setUserBooks((prev) => {
                const updated = { ...prev };
                delete updated[book.openLibraryKey];
                return updated;
            });
        } catch (err) {
            console.error(`Error removing ${book.title}:`, err.message);
        }
    };

    const getBookStatus = (openLibraryKey) => userBooks[openLibraryKey] || [];

    const value = {
        setBookStatus,
        deleteUserBook,
        getBookStatus,
        userBooks
    };

    return (
        <BookContext.Provider value={value}>
            {children}
        </BookContext.Provider>
    );

};



