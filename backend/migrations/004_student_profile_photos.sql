CREATE TABLE IF NOT EXISTS student_profile_photos (
    user_id INT UNSIGNED PRIMARY KEY,
    mime_type VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    byte_size INT UNSIGNED NOT NULL,
    image_data MEDIUMBLOB NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    CONSTRAINT fk_profile_photo_user FOREIGN KEY (user_id) REFERENCES user_profiles (id) ON DELETE CASCADE,
    CONSTRAINT ck_profile_photo_mime CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
    CONSTRAINT ck_profile_photo_size CHECK (byte_size > 0 AND byte_size <= 2097152)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
