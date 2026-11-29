import "../css/Notes.css";
import { useParams, useLocation } from 'react-router-dom';
import { useState, useEffect, useMemo } from 'react';
import { useEditor, EditorContent, } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { authenticatedFetch } from '../api/client';
import LoadingState from '../components/LoadingState';
import { formatBookTitle } from '../utils/formatBookTitle';

function SaveControls({ editor, userBookId }) {
    const doc = editor.state.doc;
    const notes = useMemo(() => editor.getHTML(), [editor, doc]);
    const [savedNotes, setSavedNotes] = useState(notes);
    const [saveState, setSaveState] = useState('idle');
    const hasChanges = notes !== savedNotes;
    const saving = saveState === 'saving';
    const failed = saveState === 'failed';

    async function saveNotes() {
        if (saving || (!hasChanges && !failed)) return;
        const submittedNotes = editor.getHTML();
        setSaveState('saving');
        try {
            const response = await authenticatedFetch('/api/notes', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ user_book_id: userBookId, notes: submittedNotes }),
            });
            if (!response.ok) throw new Error('Save failed');
            setSavedNotes(submittedNotes);
            setSaveState('idle');
        } catch {
            setSaveState('failed');
        }
    }

    let status = hasChanges ? 'Unsaved changes' : 'Saved';
    if (failed) status = 'Could not save your notes. Your draft is still here.';

    return (
        <div className="note-actions">
            <button className="save-button" onClick={saveNotes} disabled={saving || (!hasChanges && !failed)}>
                {failed ? 'Retry' : 'Save Notes'}
            </button>
            {saving ? <LoadingState compact>Saving…</LoadingState> : <span role="status">{status}</span>}
        </div>
    );
}

function NoteEditor({ initialNotes, userBookId }) {
    const editor = useEditor({
        extensions: [StarterKit],
        content: initialNotes,
        immediatelyRender: false,
        shouldRerenderOnTransaction: true,
    });
    if (!editor) return <LoadingState>Opening your notes…</LoadingState>;

    return (
        <>
            <div className="toolbar">
                <button
                    onClick={() => editor.chain().focus().toggleBold().run()}
                    disabled={
                        !editor.can()
                            .chain()
                            .focus()
                            .toggleBold()
                            .run()
                    }
                    className={editor.isActive('bold') ? 'is-active' : ''}
                >
                    Bold
                </button>
                <button
                    onClick={() => editor.chain().focus().toggleItalic().run()}
                    disabled={
                        !editor.can()
                            .chain()
                            .focus()
                            .toggleItalic()
                            .run()
                    }
                    className={editor.isActive('italic') ? 'is-active' : ''}
                >
                    Italic
                </button>
                <button
                    onClick={() => editor.chain().focus().setParagraph().run()}
                    className={editor.isActive('paragraph') ? 'is-active' : ''}
                >
                    Paragraph
                </button>
                <button
                    onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
                    className={editor.isActive('heading', { level: 1 }) ? 'is-active' : ''}
                >
                    H1
                </button>
                <button
                    onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
                    className={editor.isActive('heading', { level: 2 }) ? 'is-active' : ''}
                >
                    H2
                </button>
                <button
                    onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
                    className={editor.isActive('heading', { level: 3 }) ? 'is-active' : ''}
                >
                    H3
                </button>

                <button
                    onClick={() => editor.chain().focus().toggleBulletList().run()}
                    className={editor.isActive('bulletList') ? 'is-active' : ''}
                >
                    .
                </button>
                <button
                    onClick={() => editor.chain().focus().toggleOrderedList().run()}
                    className={editor.isActive('orderedList') ? 'is-active' : ''}
                >
                    1,2,3
                </button>
                <button onClick={() => editor.chain().focus().setHorizontalRule().run()}>
                    Horizontal Rule
                </button>
            </div>
            <EditorContent editor={editor} className="prose" />
            <SaveControls editor={editor} userBookId={userBookId} />
        </>
    );
}

function BookNote({ userBookId }) {
    const [result, setResult] = useState(null);
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        async function loadNotes() {
            try {
                const response = await authenticatedFetch(
                    `/api/notes?user_book_id=${encodeURIComponent(userBookId)}`,
                    { signal: controller.signal },
                );
                if (!response.ok) throw new Error('Load failed');
                const { notes } = await response.json();
                if (typeof notes !== 'string') throw new Error('Missing note content');
                if (!controller.signal.aborted) setResult({ notes });
            } catch {
                if (!controller.signal.aborted) setResult({ error: true });
            }
        }
        loadNotes();
        return () => controller.abort();
    }, [userBookId, attempt]);

    if (!result) return <LoadingState>Opening your notes…</LoadingState>;
    if (!result.error) {
        return <NoteEditor initialNotes={result.notes} userBookId={userBookId} />;
    }

    function retryLoad() {
        setResult(null);
        setAttempt(previous => previous + 1);
    }

    return (
        <div className="note-actions">
            <button className="save-button" disabled>Save Notes</button>
            <span role="alert">Could not load your notes.</span>
            <button onClick={retryLoad}>Retry</button>
        </div>
    );
}

export default function Notes() {
    const { user_book_id: userBookId } = useParams();
    const { state } = useLocation();
    const book = state?.book;
    const title = formatBookTitle(book?.title);
    return (
        <div className="notes-container">
            {book ? (
                <div className="note-book-info">
                    <div className="note-book-cover">
                        <img src={book.url} alt={title} />
                    </div>
                    <div className="note-book-details">
                        <h1>{title}</h1>
                        <h3>{book.author}</h3>
                    </div>
                </div>
            ) : <h1>Book notes</h1>}
            <BookNote key={userBookId} userBookId={userBookId} />
        </div>
    );
}
