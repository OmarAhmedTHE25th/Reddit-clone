import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AxiosError } from 'axios';
import { createCommunity } from '../api/posts';
import AppShell from '../components/layout/AppShell';

// Same rules as `createCommunitySchema` on the server
const NAME_PATTERN = /^[a-zA-Z0-9_]{3,21}$/;
const NAME_MAX = 21;
const DESCRIPTION_MAX = 500;

function errorMessage(err: unknown): string {
  const axiosErr = err as AxiosError<{ error?: string; details?: Array<{ message: string }> }>;
  return (
    axiosErr.response?.data?.details?.[0]?.message ||
    axiosErr.response?.data?.error ||
    'Could not create the community. Try again.'
  );
}

/*!
* @brief `/communities/create`: pick a name and an optional description.
* The server makes the creator a member and moderator in the same step.
*/
export default function CreateCommunityPage() {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const trimmedName = name.trim();
  const nameValid = NAME_PATTERN.test(trimmedName);
  const showNameHint = trimmedName.length > 0 && !nameValid;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!nameValid || submitting) return;

    setError(null);
    setSubmitting(true);
    try {
      const { community } = await createCommunity({
        name: trimmedName,
        description: description.trim() || null,
      });
      navigate(`/r/${community.name}`);
    } catch (err) {
      setError(errorMessage(err)); // e.g. 409 when the name is taken
      setSubmitting(false);
    }
  }

  return (
    <AppShell>
      <form className="create-post-page" onSubmit={handleSubmit}>
        <h1 className="create-post-heading">Create a community</h1>

        <label className="form-label" htmlFor="community-name">
          Name
        </label>
        <input
          id="community-name"
          className="title-input"
          placeholder="r/"
          value={name}
          maxLength={NAME_MAX}
          autoComplete="off"
          onChange={(event) => setName(event.target.value)}
        />
        <p className="muted" style={{ margin: 0, color: showNameHint ? 'var(--danger)' : undefined }}>
          3-21 characters: letters, numbers and underscores. You can&apos;t change it later.
        </p>

        <label className="form-label" htmlFor="community-description">
          Description (optional)
        </label>
        <textarea
          id="community-description"
          className="body-input"
          placeholder="What is this community about?"
          value={description}
          maxLength={DESCRIPTION_MAX}
          onChange={(event) => setDescription(event.target.value)}
        />
        <div className="char-count">
          {description.length}/{DESCRIPTION_MAX}
        </div>

        {error && <div className="alert alert-error">{error}</div>}
        <div className="create-post-actions">
          <Link to="/" className="btn btn-secondary">
            Cancel
          </Link>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={!nameValid || submitting}
          >
            {submitting ? 'Creating...' : 'Create community'}
          </button>
        </div>
      </form>
    </AppShell>
  );
}
