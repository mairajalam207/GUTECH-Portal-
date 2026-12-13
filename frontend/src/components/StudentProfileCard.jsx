import { Link } from 'react-router-dom';
import StatusMessage from './StatusMessage.jsx';
import StudentProfilePhoto from './StudentProfilePhoto.jsx';

function formatRecordOverview(recordsResult) {
  if (!recordsResult || recordsResult.status === 'loading') return 'Loading record data';
  if (recordsResult.status === 'error') return 'Unavailable right now';
  if (recordsResult.status === 'denied') return 'No record read grant';
  const records = recordsResult.records || [];
  if (!records.length) return '0 submitted records';
  const pending = records.filter((item) => item.reviewStatus === 'pending').length;
  return `${records.length} ${records.length === 1 ? 'record' : 'records'} (${pending} pending)`;
}

export default function StudentProfileCard({ user, profileState, recordsResult }) {
  const profile = profileState.profile;
  const hasPhoto = Boolean(profile?.hasPhoto && profile?.photoUrl);

  const fields = [
    { label: 'Full name', value: profile?.displayName || user.displayName, available: true },
    { label: 'Portal ID', value: `#${profile?.profileId ?? user.profileId}`, available: true },
    { label: 'Academic records', value: formatRecordOverview(recordsResult), available: true },
    { label: 'Student number', value: 'Not assigned yet', available: false },
    { label: 'Department & faculty', value: 'Not assigned yet', available: false },
    { label: 'Academic level', value: 'Not assigned yet', available: false },
  ];

  return (
    <section className="profile-card" aria-labelledby="student-profile-heading">
      <div className="profile-card__header">
        <div className="profile-card__identity">
          <h2 id="student-profile-heading" className="profile-card__name">
            {profile?.displayName || user.displayName}
          </h2>
          <div className="profile-card__badges">
            <span className="role-pill">Student</span>
            <span className="profile-card__id-chip">Portal ID #{profile?.profileId ?? user.profileId}</span>
          </div>
        </div>
        <Link className="btn-secondary profile-card__action" to="/student/profile">
          {hasPhoto ? 'Manage photo' : 'Add photo'}
        </Link>
      </div>

      {profileState.status === 'error' && (
        <div className="profile-card__notice">
          <StatusMessage tone="error">Profile photo status could not be loaded.</StatusMessage>
          <button type="button" className="btn-secondary" onClick={profileState.reload}>
            Retry
          </button>
        </div>
      )}

      <div className="profile-card__body">
        <div className="profile-card__media">
          <StudentProfilePhoto
            displayName={profile?.displayName || user.displayName}
            photoUrl={profile?.photoUrl || null}
            size="card"
          />
          <p className="profile-card__photo-caption">
            {profileState.status === 'loading' && !profile
              ? 'Checking photo…'
              : hasPhoto
                ? 'Uploaded profile photo'
                : 'No photo uploaded (initials shown)'}
          </p>
        </div>

        <dl className="profile-card__details">
          {fields.map(({ label, value, available }) => (
            <div key={label} className="profile-card__field">
              <dt className="profile-card__label">{label}</dt>
              <dd className={available ? 'profile-card__value' : 'profile-card__unavailable'}>
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
