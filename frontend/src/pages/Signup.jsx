import { useContext, useState } from 'react';
import { AuthContext } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import '../css/Auth.css';
import LoadingState from "../components/LoadingState";

function Signup() {

    const { signUp } = useContext(AuthContext);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const navigate = useNavigate();
    const [submitting, setSubmitting] = useState(false);
    
    const handleSignup = async (e) => {
        e.preventDefault();
        if (submitting) return;
        setSubmitting(true);
        const { error } = await signUp({ email, password });
        setSubmitting(false);
        
        if (error) {
            console.error("Sign up failed:", error.message);
            alert("Signup failed. Try again.");
        } else {
            navigate("/home");
        }
    };

    return (
        <div className="user-detail-container auth-card">
            <h2>Sign Up</h2>
            <form onSubmit={handleSignup}>
                <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email"
                    className="user-input-field"
                />
                <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    className="user-input-field"
                />
                <button type="submit" disabled={submitting}>
                    {submitting ? <LoadingState compact>Creating account…</LoadingState> : "Sign Up"}
                </button>
            </form>
            <p>
                Already have an account? <a href="/">Log In</a>
            </p>
        </div>
    );
}

export default Signup;
