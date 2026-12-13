import { useEffect, useState } from 'react';

export function initialsFromName(name) {
  const parts = String(name || 'User').trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map((part) => part[0].toUpperCase()).join('') || 'U';
}

export default function StudentProfilePhoto({
  displayName,
  photoUrl,
  alt,
  size = 'card',
}) {
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [photoUrl]);

  const showImage = Boolean(photoUrl) && !imageFailed;
  const initials = initialsFromName(displayName);

  return (
    <div className={`student-photo student-photo--${size}`}>
      {showImage ? (
        <img
          key={photoUrl}
          className="student-photo__img"
          src={photoUrl}
          alt={alt || `${displayName} profile photo`}
          onError={() => setImageFailed(true)}
        />
      ) : (
        <span
          className="student-photo__placeholder"
          role="img"
          aria-label={`${displayName} initials placeholder`}
        >
          <span aria-hidden="true">{initials}</span>
        </span>
      )}
    </div>
  );
}
