import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ImagePlus } from 'lucide-react';
import {
  createPost,
  fetchCommunities,
  type CommunitySummary,
} from '../api/posts';
import { uploadImage } from '../api/images';
import AppShell from '../components/layout/AppShell';
import { ACCEPTED_IMAGE_TYPES, MAX_UPLOAD_BYTES } from '../utils/image';

export default function CreatePostPage() {
  const { community: communityParam } = useParams();
  const navigate = useNavigate();
  const [communities, setCommunities] = useState<CommunitySummary[]>([]);
  const [community, setCommunity] = useState(communityParam ?? '');
  const [type, setType] = useState<'TEXT' | 'LINK' | 'IMAGE'>('TEXT');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [url, setUrl] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    fetchCommunities(undefined, 100)
      .then((next) => {
        if (active) setCommunities(next);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (communityParam) setCommunity(communityParam);
  }, [communityParam]);

  // Local preview of the picked file; the object URL is released when it changes
  useEffect(() => {
    if (!imageFile) {
      setImagePreview(null);
      return;
    }
    const previewUrl = URL.createObjectURL(imageFile);
    setImagePreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [imageFile]);

  function pickImage(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
      setError('Choose a JPEG, PNG, GIF or WebP image.');
      return;
    }
    // Other formats are shrunk before upload; GIFs are sent as they are
    if (file.type === 'image/gif' && file.size > MAX_UPLOAD_BYTES) {
      setError('GIFs must be 4 MB or smaller.');
      return;
    }
    setImageFile(file);
  }

  async function submit() {
    setError(null);
    setSubmitting(true);
    try {
      // Upload first so the post can point at the stored image
      let imageId: string | null = null;
      if (type === 'IMAGE' && imageFile) {
        try {
          imageId = (await uploadImage(imageFile)).id;
        } catch (uploadError) {
          setError(uploadError instanceof Error ? uploadError.message : 'Could not upload the image.');
          return;
        }
      }

      const post = await createPost(community, {
        title: title.trim(),
        body: type === 'TEXT' ? body : null,
        type,
        url: type === 'LINK' ? url : null,
        imageId,
      });
      navigate(`/r/${community}/comments/${post.id}/${post.slug}`);
    } catch {
      setError('Could not create the post. Check the community and try again.');
    } finally {
      setSubmitting(false);
    }
  }


  const disabled =
    !community ||
    !title.trim() ||
    (type === 'LINK' && !url) ||
    (type === 'IMAGE' && !imageFile) ||
    submitting;

  return (
    <AppShell>
      <div className="create-post-page">
        <h1 className="create-post-heading">Create post</h1>

        <label className="form-label" htmlFor="community">
          Community
        </label>
        <select
          id="community"
          className="community-select"
          value={community}
          onChange={(event) => setCommunity(event.target.value)}
        >
          <option value="">Choose a community</option>
          {communities.map((item) => (
            <option key={item.id} value={item.name}>
              r/{item.name}
            </option>
          ))}
        </select>

        <div className="tabs">
          <button
            type="button"
            className={`tab${type === 'TEXT' ? ' active' : ''}`}
            onClick={() => setType('TEXT')}
          >
            Text
          </button>
          <button
            type="button"
            className={`tab${type === 'LINK' ? ' active' : ''}`}
            onClick={() => setType('LINK')}
          >
            Link
          </button>
          <button
            type="button"
            className={`tab${type === 'IMAGE' ? ' active' : ''}`}
            onClick={() => setType('IMAGE')}
          >
            Image
          </button>
        </div>

        <input
          className="title-input"
          placeholder="Title"
          value={title}
          maxLength={300}
          onChange={(event) => setTitle(event.target.value)}
        />
        <div className="char-count">{title.length}/300</div>

        {type === 'TEXT' && (
          <textarea
            className="body-input"
            placeholder="Text (optional)"
            value={body}
            onChange={(event) => setBody(event.target.value)}
          />
        )}
        {type === 'LINK' && (
          <input
            className="title-input"
            placeholder="https://example.com"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
          />
        )}
        {type === 'IMAGE' &&
          (imagePreview ? (
            <div className="image-upload-preview">
              <img src={imagePreview} alt="Selected image" />
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setImageFile(null)}
                disabled={submitting}
              >
                Remove
              </button>
            </div>
          ) : (
            <label
              className={`image-dropzone${dragging ? ' dragging' : ''}`}
              onDragOver={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDragging(false);
                pickImage(event.dataTransfer.files[0]);
              }}
            >
              <ImagePlus size={24} />
              <span>Drag an image here or click to choose one</span>
              <span className="image-dropzone-hint">JPEG, PNG, GIF or WebP</span>
              <input
                type="file"
                accept={ACCEPTED_IMAGE_TYPES.join(',')}
                onChange={(event) => {
                  pickImage(event.target.files?.[0]);
                  event.target.value = ''; // Lets the same file be picked again after removing it
                }}
              />
            </label>
          ))}

        {error && <div className="alert alert-error">{error}</div>}
        <div className="create-post-actions">
          <Link
            to={community ? `/r/${community}` : '/'}
            className="btn btn-secondary"
          >
            Cancel
          </Link>
          <button
            type="button"
            className="btn btn-primary"
            disabled={disabled}
            onClick={submit}
          >
            {submitting ? 'Posting...' : 'Post'}
          </button>
        </div>
      </div>
    </AppShell>
  );
}
