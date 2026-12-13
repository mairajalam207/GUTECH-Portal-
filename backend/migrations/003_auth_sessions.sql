CREATE TABLE IF NOT EXISTS auth_sessions (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    secret_hash BINARY(32) NOT NULL UNIQUE,
    user_id INT UNSIGNED NOT NULL,
    firebase_auth_time BIGINT UNSIGNED NOT NULL,
    created_at DATETIME(6) NOT NULL,
    expires_at DATETIME(6) NOT NULL,
    revoked_at DATETIME(6) NULL,
    UNIQUE KEY uq_session_exchange (user_id, firebase_auth_time),
    KEY ix_session_expiry (expires_at),
    CONSTRAINT fk_session_user FOREIGN KEY (user_id) REFERENCES user_profiles (id),
    CONSTRAINT ck_session_dates CHECK (expires_at > created_at AND (revoked_at IS NULL OR revoked_at >= created_at))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
