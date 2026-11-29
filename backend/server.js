const express = require('express');
const { createClient } = require('@supabase/supabase-js');
const cors = require('cors');
require('dotenv').config();

const app = express();
const port = process.env.PORT || 3001;

// Middleware
app.use(cors({
  origin: [
    'https://great-reads-bookshelf.vercel.app',
    'https://great-reads-git-main-camdenkitowski-projects.vercel.app',
    'https://great-reads-backend.vercel.app',
    'https://great-reads.dev',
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
  const { book, status } = req.body ?? {};
  if (typeof book?.openLibraryKey !== 'string' || !book.openLibraryKey.trim() ||
      typeof book.title !== 'string' || !book.title.trim() ||
      !['wishlist', 'reading', 'done'].includes(status)) {
    return res.status(400).json({ error: 'Invalid book or shelf' });
  }

  try {
    const { error } = await req.supabase.rpc('set_bookshelf_status', {
      p_key: book.openLibraryKey,
      p_title: book.title,
      p_author: book.author ?? null,
      p_cover_i: book.cover_i ?? null,
      p_status: status
    });
    if (error) {
      console.error('Could not save bookshelf status:', error.code, error.message);
      return res.status(500).json({ error: 'Could not save this book. Please try again.' });
    }
    res.json({ openLibraryKey: book.openLibraryKey, status });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Delete user book
app.delete('/api/delete-user-book', requireUser, async (req, res) => {
  const { user_book_id, book_id, openLibraryKey } = req.body ?? {};
  // Older bookshelf clients identify their entry by catalog ID.
  const column = user_book_id == null ? 'book_id' : 'user_book_id';
  const id = user_book_id ?? book_id;
  if (!(typeof id === 'string' && id.trim()) && !Number.isSafeInteger(id)) {
    return res.status(400).json({ error: 'A bookshelf entry ID is required' });
  }

  try {
    const { data, error } = await req.supabase
      .from('UserBooks')
      .delete()
      .eq('user_id', req.user.id)
      .eq(column, id)
      .select('user_book_id');

    if (error) {
      return res.status(500).json({ error: error.message });
    }

    if (!data.length) return res.status(404).json({ error: 'No matching bookshelf entry was removed' });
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
  const { token, newPassword } = req.body ?? {};
  if (typeof token !== 'string' || !token || /\s/.test(token) ||
      typeof newPassword !== 'string' || !newPassword) {
    return res.status(400).json({ error: 'Token and new password are required' });
  }
  try {
    // Supabase verifies the bearer token and updates the account it belongs to.
    const authUrl = `${process.env.SUPABASE_URL.replace(/\/$/, '')}/auth/v1/user`;
    const response = await fetch(authUrl, {
      method: 'PUT',
      redirect: 'error',
      headers: {
        apikey: process.env.SUPABASE_KEY,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ password: newPassword })
    });
    if (response.status === 401 || response.status === 403) {
      return res.status(response.status).json({ error: 'Password reset link is invalid or has expired. Request a new link.' });
    }
    if (!response.ok) {
      if (response.status >= 500) throw new Error('Supabase Auth unavailable');
      const details = await response.json();
      return res.status(response.status).json({ error: details.msg || details.message || 'Could not update password' });
    }
    res.json({ message: 'Password updated successfully' });
  } catch {
    res.status(502).json({ error: 'Could not reach Supabase Auth. Please try again.' });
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
