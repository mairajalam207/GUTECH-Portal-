import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  formatPhotoMimeLabel,
  formatPhotoSize,
  profilePhotoErrorMessage,
  removeStudentProfilePhoto,
  uploadStudentProfilePhoto,
  validateProfilePhotoFile,
} from '../api/studentProfile.js';
import { useSession } from '../auth/SessionProvider.jsx';
import StatusMessage from '../components/StatusMessage.jsx';
import StudentProfilePhoto from '../components/StudentProfilePhoto.jsx';

export default function StudentProfilePage({ user, profileState, recordsResult }) {
  const { handleAccessError } = useSession();
  const [staged, setStaged] = useState(null);
  const [busyAction, setBusyAction] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const busy = busyAction !== null;
  const fileInputRef = useRef(null);
  const requestRef = useRef(null);

  const profile = profileState.profile;
  const displayName = profile?.displayName || user.displayName;
  const profileId = profile?.profileId ?? user.profileId;
  const hasSavedPhoto = Boolean(profile?.hasPhoto && profile?.photoUrl);

  useEffect(() => {
    const currentUrl = staged?.previewUrl;
    return () => {
      if (currentUrl) URL.revokeObjectURL(currentUrl);
    };
  }, [staged]);

  useEffect(() => () => {
    requestRef.current?.abort();
  }, []);

  function clearFileInput() {
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  function handleFileChange(event) {
    const file = event.target.files?.[0] || null;
    if (!file) {
      setStaged(null);
      return;
    }
    const validationError = validateProfilePhotoFile(file);
    if (validationError) {
      clearFileInput();
      setStaged(null);
      setFeedback({ tone: 'error', text: validationError });
      return;
    }
    const previewUrl = URL.createObjectURL(file);
    setStaged({ file, previewUrl });
    setFeedback(null);
  }

  function handleDiscardPreview() {
    clearFileInput();
    setStaged(null);
    setFeedback(null);
    fileInputRef.current?.focus();
  }

  async function handleSave() {
    if (!staged || busy) return;
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setBusyAction('save');
    setFeedback(null);

    try {
      const updated = await uploadStudentProfilePhoto(staged.file, controller.signal);
      if (controller.signal.aborted) return;
      const hadPhotoBefore = hasSavedPhoto;
      profileState.setProfile(updated);
      clearFileInput();
      setStaged(null);
      setFeedback({
        tone: 'success',
        text: hadPhotoBefore ? 'Profile photo replaced.' : 'Profile photo saved.',
      });
    } catch (error) {
      if (controller.signal.aborted) return;
      if (handleAccessError(error)) return;
      setFeedback({ tone: 'error', text: profilePhotoErrorMessage(error) });
    } finally {
      if (requestRef.current === controller) requestRef.current = null;
      setBusyAction(null);
    }
  }

  async function handleRemove() {
    if (!hasSavedPhoto || busy) return;
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setBusyAction('remove');
    setFeedback(null);

    try {
      const updated = await removeStudentProfilePhoto(controller.signal);
      if (controller.signal.aborted) return;
      profileState.setProfile(updated);
      clearFileInput();
      setStaged(null);
      setFeedback({ tone: 'success', text: 'Profile photo removed.' });
    } catch (error) {
      if (controller.signal.aborted) return;
      if (handleAccessError(error)) return;
      setFeedback({ tone: 'error', text: profilePhotoErrorMessage(error) });
    } finally {
      if (requestRef.current === controller) requestRef.current = null;
      setBusyAction(null);
    }
  }

  const activePhotoUrl = staged?.previewUrl || profile?.photoUrl || null;
  let statusBadgeClass = 'coming-soon-pill';
  let statusBadgeText = 'Initials placeholder';
  let metaLine = 'No photo saved yet. Your initials are shown on the dashboard.';

  if (staged) {
    statusBadgeClass = 'status-pill status-pill--pending';
    statusBadgeText = 'Unsaved preview';
    const sizeText = formatPhotoSize(staged.file.size);
    metaLine = `${staged.file.name}${sizeText ? ` (${sizeText})` : ''}`;
  } else if (hasSavedPhoto) {
    statusBadgeClass = 'status-pill status-pill--reviewed';
    statusBadgeText = 'Saved photo';
    const mimeLabel = formatPhotoMimeLabel(profile.mimeType);
    const sizeText = formatPhotoSize(profile.byteSize);
    metaLine = sizeText ? `${mimeLabel}, ${sizeText}` : mimeLabel;
  } else if (profileState.status === 'loading') {
    metaLine = 'Checking saved photo status…';
  }

  const recordCount = recordsResult.status === 'ready' ? recordsResult.records.length : null;

  return (
    <div className="workspace">
      <div className="workspace__header">
        <div className="workspace__heading-group">
          <div className="workspace__title-row">
            <h1 className="workspace__title">My Profile</h1>
            <span className="role-pill">Student</span>
          </div>
          <p className="workspace__greeting">{displayName}</p>
          <p className="workspace__subtitle">
            Upload, preview, replace, or remove the profile photo shown on your student dashboard.
          </p>
        </div>
        <Link className="btn-secondary workspace__back-link" to="/student">
          Back to dashboard
        </Link>
      </div>

      <div className="workspace__grid">
        <div className="workspace__primary">
          <section className="panel" aria-labelledby="profile-photo-heading">
            <div className="panel__header">
              <div>
                <h2 id="profile-photo-heading" className="panel__title">Profile photo</h2>
                <p className="panel__subtitle">
                  Only your signed-in student account can view or update this photo.
                </p>
              </div>
              <span className={statusBadgeClass}>{statusBadgeText}</span>
            </div>

            <div className="profile-photo-editor">
              {profileState.status === 'error' && (
                <div className="profile-card__notice">
                  <StatusMessage tone="error">Current profile photo status could not be loaded.</StatusMessage>
                  <button type="button" className="btn-secondary" onClick={profileState.reload}>
                    Retry
                  </button>
                </div>
              )}

              <div className="profile-photo-stage">
                <StudentProfilePhoto
                  displayName={displayName}
                  photoUrl={activePhotoUrl}
                  alt={staged ? `${displayName} selected photo preview` : `${displayName} profile photo`}
                  size="preview"
                />
                <div className="profile-photo-stage__summary">
                  <p className="profile-photo-stage__meta">{metaLine}</p>
                  <p className="profile-upload__hint">
                    Supported formats: PNG, JPEG, or WebP up to 2 MB.
                  </p>
                </div>
              </div>

              {feedback && <StatusMessage tone={feedback.tone}>{feedback.text}</StatusMessage>}

              <div className="profile-upload__field">
                <label className="profile-upload__label" htmlFor="profile-photo-input">
                  Profile photo file
                </label>
                <input
                  ref={fileInputRef}
                  id="profile-photo-input"
                  className="profile-upload__input"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  aria-describedby="profile-photo-hint"
                  disabled={busy}
                  onChange={handleFileChange}
                />
                <p id="profile-photo-hint" className="profile-upload__hint">
                  Selecting an image opens a local preview immediately before saving.
                </p>
              </div>

              <div className="profile-upload__actions">
                <button
                  type="button"
                  className={`profile-upload__submit${busy ? ' is-busy' : ''}`}
                  disabled={!staged || busy}
                  onClick={handleSave}
                >
                  {busyAction === 'save'
                    ? 'Saving photo…'
                    : hasSavedPhoto
                      ? 'Replace photo'
                      : 'Upload photo'}
                </button>

                {staged && (
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={busy}
                    onClick={handleDiscardPreview}
                  >
                    Discard preview
                  </button>
                )}

                {hasSavedPhoto && (
                  <button
                    type="button"
                    className="btn-danger-outline"
                    disabled={busy}
                    onClick={handleRemove}
                  >
                    {busyAction === 'remove' ? 'Removing photo…' : 'Remove photo'}
                  </button>
                )}
              </div>
            </div>
          </section>
        </div>

        <aside className="workspace__rail" aria-label="Student profile details and photo rules">
          <section className="rail-card" aria-labelledby="profile-academic-heading">
            <h2 id="profile-academic-heading" className="rail-card__title">Student summary</h2>
            <dl className="account-facts">
              <div className="account-facts__row">
                <dt>Name</dt>
                <dd>{displayName}</dd>
              </div>
              <div className="account-facts__row">
                <dt>Portal ID</dt>
                <dd>#{profileId}</dd>
              </div>
              <div className="account-facts__row">
                <dt>Records</dt>
                <dd>{recordCount === null ? 'Unavailable' : `${recordCount} assigned`}</dd>
              </div>
              <div className="account-facts__row">
                <dt>Student number</dt>
                <dd className="profile-rail__unavailable">Not assigned yet</dd>
              </div>
              <div className="account-facts__row">
                <dt>Department</dt>
                <dd className="profile-rail__unavailable">Not assigned yet</dd>
              </div>
            </dl>
          </section>

          <section className="rail-card" aria-labelledby="profile-guidelines-heading">
            <h2 id="profile-guidelines-heading" className="rail-card__title">Photo guidelines</h2>
            <ul className="capability-list">
              <li>Accepted file types: PNG, JPEG, or WebP.</li>
              <li>Maximum file size: 2 MB.</li>
              <li>Stored privately with your portal profile and synced to the home card.</li>
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
