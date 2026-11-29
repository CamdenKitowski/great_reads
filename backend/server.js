const express = require('express');
const { createClient } = require('@supabase/supabase-js');
const cors = require('cors');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const app = express();
const port = process.env.PORT || 3001;

// Middleware
app.use(cors({
  origin: [
    'https://great-reads-bookshelf.vercel.app',
    'https://great-reads-git-main-camdenkitowski-projects.vercel.app',
    'https://great-reads-backend.vercel.app',
    'https://great-reads-backend-git-main-camdenkitowskis-projects.vercel.app',
    'http://localhost:3001', 
    'http://localhost:5173'
  ]
}));
app.use(express.json());

function createRequestClient(token) {
  return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: token ? { headers: { Authorization: `Bearer ${token}` } } : {}
  });
}

function bearerToken(req) {
  return /^Bearer ([^\s]+)$/i.exec(req.get('Authorization') || '')?.[1];
}

async function requireUser(req, res, next) {
  const token = bearerToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Sign in to access your bookshelf' });
  }

  const supabase = createRequestClient(token);
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) {
    const status = error?.status >= 500 ? 502 : 401;
    return res.status(status).json({ error: 'Could not verify your session' });
  }

  req.user = data.user;
  req.supabase = supabase;
  next();
}

app.get('/', (req, res) => {
  res.send("This is the backend");
});

// Fetch User Books
app.get('/api/user-books', requireUser, async (req, res) => {
  try {
    const { data, error } = await req.supabase
      .from('UserBooks')
      .select('user_book_id, Books (key, title, author, cover_i), status')
      .eq('user_id', req.user.id);

    if (error) {
      return res.status(500).json({ error: error.message });
    }

    const books = data.map(item => ({
      user_book_id: item.user_book_id,
      openLibraryKey: item.Books.key,
      title: item.Books.title,
      author: item.Books.author,
      cover_i: item.Books.cover_i,
      status: item.status
    }));

    res.json(books);
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Fetch user books by status
app.get('/api/books-by-status', requireUser, async (req, res) => {
  const { status } = req.query;
  if (!status) {
    return res.status(400).json({ error: 'Status is required' });
  }

  try {
    const { data, error } = await req.supabase
      .from('UserBooks')
      .select('book_id, user_book_id, Books (key, title, author, cover_i)')
      .eq('user_id', req.user.id)
      .eq('status', status);

    if (error) {
      return res.status(500).json({ error: error.message });
    }

    const flattenedBooks = data.map(item => ({
      user_book_id: item.user_book_id,
      book_id: item.book_id,
      openLibraryKey: item.Books.key,
      title: item.Books.title,
      author: item.Books.author,
      cover_i: item.Books.cover_i,
      url: item.Books.cover_i ? `https://covers.openlibrary.org/b/id/${item.Books.cover_i}-L.jpg` : null
    }));

    res.json(flattenedBooks);
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});


// Set Book Status
app.post('/api/set-book-status', requireUser, async (req, res) => {
  const { book, status } = req.body;
  if (!book || !status) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  console.log("book " , book);
  console.log("status " , status);

  try {
    let generatedBookId;

    const { data: existingBook, error: checkError } = await req.supabase
      .from('Books')
      .select('book_id')
      .eq('key', book.openLibraryKey)
      .maybeSingle();
    console.log(existingBook, ' this is the existing books');

    if (checkError && checkError.code !== 'PGRST116') {
      return res.status(500).json({ error: checkError.message });
    }

    // add book to books table
    if (!existingBook) {
      const { data: newBook, error: insertError } = await req.supabase
        .from('Books')
        .insert([{
          key: book.openLibraryKey,
          title: book.title,
          author: book.author,
          cover_i: book.cover_i
        }])
        .select('book_id')
        .single();

      if (insertError) {
        return res.status(500).json({ error: insertError.message });
      }
      generatedBookId = newBook.book_id;
    } else {
      generatedBookId = existingBook.book_id;
    }

    // update the status on this book
    const { data, error } = await req.supabase
      .from('UserBooks')
      .upsert({
        user_id: req.user.id,
        book_id: generatedBookId,
        status
      }, {
        onConflict: ['user_id', 'book_id']
      })
      .select('user_book_id')
      .single();

    if (error) {
      return res.status(500).json({ error: error.message });
    }

    res.json({ openLibraryKey: book.openLibraryKey, status });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Delete user book
app.delete('/api/delete-user-book', requireUser, async (req, res) => {
  const { book_id, openLibraryKey } = req.body;
  if (!book_id) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  try {
    const { error } = await req.supabase
      .from('UserBooks')
      .delete()
      .eq('user_id', req.user.id)
      .eq('book_id', book_id);

    if (error) {
      return res.status(500).json({ error: error.message });
    }

    res.json({ openLibraryKey });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Fetch notes
app.get('/api/notes', requireUser, async (req, res) => {
  const { user_book_id } = req.query;
  if (!user_book_id) {
    return res.status(400).json({ error: 'User book ID is required' });
  }

  try {
    const { data, error } = await req.supabase
      .from('UserBooks')
      .select('notes')
      .eq('user_id', req.user.id)
      .eq('user_book_id', user_book_id)
      .single();

    if (error) {
      return res.status(500).json({ error: error.message });
    }

    res.json({ notes: data.notes || '<p></p>' });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Save notes
app.patch('/api/notes', requireUser, async (req, res) => {
  const { user_book_id, notes } = req.body;
  if (!user_book_id || !notes) {
    return res.status(400).json({ error: 'User book ID and notes are required' });
  }

  try {
    const { data, error } = await req.supabase
      .from('UserBooks')
      .update({ notes })
      .eq('user_id', req.user.id)
      .eq('user_book_id', user_book_id)
      .select('user_book_id')
      .maybeSingle();

    if (error) {
      return res.status(500).json({ error: error.message });
    }

    if (!data) return res.status(404).json({ error: 'Note not found' });
    res.json({ message: 'Notes saved successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});


// Authentication for Supbase 
app.post('/api/auth/signin', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }
  try {
    const { data, error } = await createRequestClient().auth.signInWithPassword({ email, password });
    if (error) {
      return res.status(401).json({ error: error.message });
    }
    res.json({ user: data.user, session: data.session });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/auth/signup', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }
  try {
    const { data, error } = await createRequestClient().auth.signUp({ email, password });
    if (error) {
      return res.status(400).json({ error: error.message });
    }
    res.json({ user: data.user, session: data.session });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/auth/signout', async (req, res) => {
  try {
    const token = bearerToken(req);
    if (!token) {
      return res.status(401).json({ error: 'Access token is required' });
    }
    const { error } = await createRequestClient().auth.admin.signOut(token);
    if (error && ![401, 403, 404].includes(error.status)) {
      return res.status(500).json({ error: error.message });
    }
    res.json({ message: 'Signed out successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Send email to user for password reset
app.post('/api/auth/reset-password', async (req, res) => {
  const { email } = req.body;
  if (!email) {
    return res.status(400).json({ error: 'Email is required' });
  }
  console.log('Sending message to this email: ', email);
  try {
    const { error } = await createRequestClient().auth.resetPasswordForEmail(email, {
      // Change to 'http://localhost:5173/resetPassword' for dev
      redirectTo: 'https://great-reads-bookshelf.vercel.app/resetPassword' 
    });
    if (error) {
      return res.status(400).json({ error: error.message });
    }
    res.json({ message: 'Password reset email sent' });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});


app.post('/api/auth/reset-password-confirm', async (req, res) => {
  const { token, newPassword } = req.body;
  if (!token || !newPassword) {
    return res.status(400).json({ error: 'Token and new password are required' });
  }
  try {
    // Decode the JWT to get the user ID and expiry
    const decoded = jwt.decode(token);
    if (!decoded || !decoded.sub || !decoded.exp) {
      return res.status(400).json({ error: 'Invalid token' });
    }
    // 'sub' is the user ID in Supabase JWTs
    const userId = decoded.sub; 
    const currentTime = Math.floor(Date.now() / 1000);
    if (decoded.exp < currentTime) {
      return res.status(400).json({ error: 'Token has expired' });
    }

    // Admin privileges for supabase
    const supabaseAdmin = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_SERVICE_KEY
    );

    // Update the user's password directly
    const { error } = await supabaseAdmin.auth.admin.updateUserById(userId, { password: newPassword });
    if (error) {
      console.error("Update user error:", error.message);
      return res.status(400).json({ error: error.message });
    }
    res.json({ message: 'Password updated successfully' });
  } catch (err) {
    console.error("Unexpected server error:", err);
    res.status(500).json({ error: err.message || 'Internal server error' });
  }
});

app.get('/api/auth/session', requireUser, (req, res) => {
  res.json({ user: req.user });
});

if (require.main === module) {
  app.listen(port, () => {
    console.log(`API listening on port ${port}`);
  });
}

module.exports = app;
