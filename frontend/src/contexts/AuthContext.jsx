import { createContext, useState, useEffect } from "react";

import { API_BASE_URL, authenticatedFetch } from "../api/client";

export const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
    
    const [user, setUser] = useState(null);
    const [restoringSession, setRestoringSession] = useState(true);

    useEffect(() => {
        let active = true;
        const token = localStorage.getItem('access_token');
        const isCurrent = () => active && token === localStorage.getItem('access_token');

        const getSession = async () => {
            try {
                if (!token) return;
                const response = await authenticatedFetch('/api/auth/session');
                if (!response.ok) {
                    if (response.status === 401 && isCurrent()) localStorage.removeItem('access_token');
                    throw new Error(`HTTP error! status: ${response.status}`);
                }
                const { user } = await response.json();
                if (isCurrent()) setUser(user);
            } catch (err) {
                console.error('Error fetching session:', err.message);
            } finally {
                if (active) setRestoringSession(false);
            }
        };
        getSession();
        return () => { active = false; };
    }, []);

    const signIn = async (data) => {
        try {
            const response = await fetch(`${API_BASE_URL}/api/auth/signin`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data),
            });
            if (!response.ok) {
                const { error } = await response.json();
                throw new Error(error || 'Sign-in failed');
            }
            const { user, session } = await response.json();
            localStorage.setItem('access_token', session.access_token);
            setUser(user);
            return { data: { user, session }, error: null };
        } catch (err) {
            console.error('Sign-in error:', err.message);
            return { data: null, error: err.message };
        }
    };

    const signUp = async (data) => {
        try {
            const response = await fetch(`${API_BASE_URL}/api/auth/signup`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data),
            });
            if (!response.ok) {
                const { error } = await response.json();
                throw new Error(error || 'Sign-up failed');
            }
            const { user, session } = await response.json();
            localStorage.setItem('access_token', session.access_token);
            setUser(user);
            return { data: { user, session }, error: null };
        } catch (err) {
            console.error('Sign-up error:', err.message);
            return { data: null, error: err.message };
        }
    };

    const signOut = async () => {
        try {
            const response = await authenticatedFetch('/api/auth/signout', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
            });
            if (!response.ok && response.status !== 401) {
                throw new Error('Sign-out failed');
            }
            localStorage.removeItem('access_token');
            setUser(null);
            return { error: null };
        } catch (err) {
            console.error('Sign-out error:', err.message);
            return { error: err.message };
        }
    };

    const resetPassword = async (email) => {
        try {
            const response = await fetch(`${API_BASE_URL}/api/auth/reset-password`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email }),
            });
            if (!response.ok) {
                const { error } = await response.json();
                throw new Error(error || 'Password reset failed');
            }
            const { message } = await response.json(); // Extract message from response
            console.log('Sending message to this email: ', email);
            return { data: { message }, error: null };
        } catch (err) {
            console.error('Password reset error:', err.message);
            return { data: null, error: err.message };
        }
    };

    const updatePassword = async (token, newPassword) => {
        try {
            const response = await fetch(`${API_BASE_URL}/api/auth/reset-password-confirm`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token, newPassword }),
            });
            if (!response.ok) {
                const { error } = await response.json();
                throw new Error(error || 'Password update failed');
            }
            const { message } = await response.json();
            return { data: { message }, error: null };
        } catch (err) {
            console.error('Password update error:', err.message);
            return { data: null, error: err.message };
        }
    };

    const value = {
        user,
        restoringSession,
        signIn,
        signUp,
        signOut,
        resetPassword,
        updatePassword,
        API_BASE_URL,
    };

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
