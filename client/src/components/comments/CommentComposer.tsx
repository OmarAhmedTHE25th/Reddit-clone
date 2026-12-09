import { useEffect, useRef, useState } from 'react';

interface Props {
  placeholder?: string;
  initialValue?: string;
  submitLabel?: string;
  autoFocus?: boolean;
  /** Starts as a one-line pill and opens into a full editor on focus. */
  collapsible?: boolean;
  onSubmit: (body: string) => Promise<void>;
  onCancel?: () => void;
}

const MAX_LENGTH = 10000;

export default function CommentComposer({
  placeholder = 'Add a comment',
  initialValue = '',
  submitLabel = 'Comment',
  autoFocus = false,
  collapsible = false,
  onSubmit,
  onCancel,
}: Props) {
  const [body, setBody] = useState(initialValue);
  const [expanded, setExpanded] = useState(!collapsible || autoFocus);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (autoFocus) {
      const el = textareaRef.current;
      el?.focus();
      el?.setSelectionRange(el.value.length, el.value.length);
    }
  }, [autoFocus]);

  async function submit() {
    const trimmed = body.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit(trimmed);
      setBody('');
      if (collapsible) setExpanded(false);
    } catch (err) {
      const message =
        (err as { response?: { data?: { error?: string } } }).response?.data
          ?.error ?? 'Could not save your comment.';
      setError(message);
    } finally {
      setSubmitting(false);
    }
  }

  function cancel() {
    setBody(initialValue);
    setError(null);
    if (collapsible) setExpanded(false);
    onCancel?.();
  }

  if (!expanded) {
    return (
      <button
        type="button"
        className="comment-composer-collapsed"
        onClick={() => {
          setExpanded(true);
          window.setTimeout(() => textareaRef.current?.focus(), 0);
        }}
      >
        {placeholder}
      </button>
    );
  }

  return (
    <div className="comment-composer">
      <textarea
        ref={textareaRef}
        className="comment-composer-input"
        value={body}
        placeholder={placeholder}
        maxLength={MAX_LENGTH}
        rows={3}
        onChange={(event) => setBody(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            void submit();
          } else if (event.key === 'Escape') {
            cancel();
          }
        }}
      />
      {error && <p className="comment-error">{error}</p>}
      <div className="comment-composer-actions">
        {body.length > MAX_LENGTH * 0.9 && (
          <span className="char-count">
            {body.length}/{MAX_LENGTH}
          </span>
        )}
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={cancel}
          disabled={submitting}
        >
          Cancel
        </button>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => void submit()}
          disabled={!body.trim() || submitting}
        >
          {submitting ? 'Saving...' : submitLabel}
        </button>
      </div>
    </div>
  );
}
