import "../css/BookCard.css";
import { Link } from "react-router-dom";
import { useContext, useId, useState } from 'react';
import Button from '@mui/material/Button';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Divider from '@mui/material/Divider';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import { BookContext } from '../contexts/BookContext';
import { formatBookTitle } from '../utils/formatBookTitle';


function BookCard({ book }) {

    const [bookCardAnchorEl, setbookCardAnchorEl] = useState(null);
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState('');
    const [deleteOpen, setDeleteOpen] = useState(false);
    const dialogId = useId();
    const bookCardOpen = Boolean(bookCardAnchorEl);
    const { setBookStatus, deleteUserBook, getUserBook } = useContext(BookContext);
    const savedBook = getUserBook(book.openLibraryKey);
    const currentStatus = savedBook?.status;
    const shelfEntry = book.user_book_id != null ? book : savedBook;

    const handleBookCardClick = (event) => {
        setbookCardAnchorEl(event.currentTarget);
    };

    const closeDeleteDialog = () => {
        if (saving) return;
        setDeleteOpen(false);
        setSaveError('');
    };

    const handleShelfAction = async (action) => {
        setbookCardAnchorEl(null);
        setSaveError('');
        setSaving(true);
        try {
            if (action === 'delete') {
                await deleteUserBook(shelfEntry);
                setDeleteOpen(false);
            } else {
                await setBookStatus(book, action);
            }
        } catch (error) {
            setSaveError(error instanceof TypeError ? 'Could not reach your bookshelf. Please try again.' : error.message);
        } finally {
            setSaving(false);
        }
    };

    const shortenTitleByWords = (title, maxWords) => {
        const words = title.split(' ');
        if (words.length > maxWords) {
            return words.slice(0, maxWords).join(' ') + '...';
        }
        return title;
    };

    const notesLink = book.user_book_id ? `/notes/${book.user_book_id}` : null;
    const title = formatBookTitle(book.title);

    return (
        <div className="book-card">
            <div className="book-poster">
                <img src={book.url} alt={title} />
                <div className="book-overlay">
                    <Button
                        id="bookcard-button"
                        aria-controls={bookCardOpen ? 'bookcard-menu' : undefined}
                        aria-haspopup="true"
                        aria-expanded={bookCardOpen ? 'true' : undefined}
                        onClick={handleBookCardClick}
                        disabled={saving}
                    >
                        {saving ? 'Saving…' : 'Move to Bookshelf'}
                    </Button>
                    <Menu
                        id="bookcard-menu"
                        anchorEl={bookCardAnchorEl}
                        open={bookCardOpen}
                        onClose={() => setbookCardAnchorEl(null)}
                        slotProps={{
                            list: {
                                'aria-labelledby': 'bookcard-button',
                            },
                        }}
                        disableScrollLock={true}
                    >
                        <MenuItem
                            onClick={() => handleShelfAction('wishlist')}
                            disabled={currentStatus === 'wishlist'}
                        >
                            Wishlist
                        </MenuItem>
                        <MenuItem
                            onClick={() => handleShelfAction('reading')}
                            disabled={currentStatus === 'reading'}
                        >
                            Reading
                        </MenuItem>
                        <MenuItem onClick={() =>
                            handleShelfAction('done')}
                            disabled={currentStatus === 'done'}
                        >
                            Done
                        </MenuItem>
                        <Divider />
                        <MenuItem disabled={!shelfEntry} onClick={() => {
                            setbookCardAnchorEl(null);
                            setSaveError('');
                            setDeleteOpen(true);
                        }}>
                            Delete
                        </MenuItem>
                    </Menu>
                </div>
            </div>
            <div className="book-details">
                <div className="book-info">
                    <h3 title={title}>{shortenTitleByWords(title, 8)}</h3>
                    <p>{book.author}{book.firstPublishYear != null && ` · ${book.firstPublishYear}`}</p>
                    {saveError && !deleteOpen && <p role="alert">{saveError}</p>}
                </div>
                <div className="book-notes">
                    {notesLink ? (
                        <Link to={notesLink} state={{ book }}>Notes</Link>
                    ) : (
                        <span></span>
                    )}

                </div>
            </div>
            <Dialog
                className="delete-book-dialog"
                open={deleteOpen}
                onClose={closeDeleteDialog}
                aria-labelledby={dialogId}
            >
                <DialogTitle id={dialogId}>Delete from your bookshelf?</DialogTitle>
                {saveError && <DialogContent><p role="alert">{saveError}</p></DialogContent>}
                <DialogActions disableSpacing>
                    <Button variant="outlined" autoFocus disabled={saving} onClick={closeDeleteDialog}>Cancel</Button>
                    <Button color="error" variant="contained" disableElevation disabled={saving || !shelfEntry}
                        onClick={() => handleShelfAction('delete')}>
                        {saving ? 'Deleting…' : 'Delete book'}
                    </Button>
                </DialogActions>
            </Dialog>
        </div>
    );
}

export default BookCard;
