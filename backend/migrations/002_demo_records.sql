CREATE TABLE IF NOT EXISTS departments (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS staff_assignments (
    user_id INT UNSIGNED NOT NULL,
    role_id INT UNSIGNED NOT NULL,
    department_id INT UNSIGNED NOT NULL,
    PRIMARY KEY (user_id, role_id, department_id),
    CONSTRAINT fk_assignment_current_role FOREIGN KEY (user_id, role_id) REFERENCES user_profiles (id, role_id),
    CONSTRAINT fk_assignment_department FOREIGN KEY (department_id) REFERENCES departments (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS student_records (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    owner_user_id INT UNSIGNED NOT NULL,
    department_id INT UNSIGNED NOT NULL,
    summary VARCHAR(255) NOT NULL,
    review_status VARCHAR(8) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'pending',
    reviewed_by_user_id INT UNSIGNED NULL,
    reviewed_at DATETIME(6) NULL,
    KEY ix_record_owner (owner_user_id, id),
    KEY ix_record_department (department_id, id),
    CONSTRAINT fk_record_owner FOREIGN KEY (owner_user_id) REFERENCES user_profiles (id),
    CONSTRAINT fk_record_department FOREIGN KEY (department_id) REFERENCES departments (id),
    CONSTRAINT fk_record_reviewer FOREIGN KEY (reviewed_by_user_id) REFERENCES user_profiles (id),
    CONSTRAINT ck_record_review CHECK (
        (review_status = 'pending' AND reviewed_by_user_id IS NULL AND reviewed_at IS NULL)
        OR (review_status = 'reviewed' AND reviewed_by_user_id IS NOT NULL AND reviewed_at IS NOT NULL)
    )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
