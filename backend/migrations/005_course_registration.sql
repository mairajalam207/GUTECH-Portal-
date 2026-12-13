CREATE TABLE IF NOT EXISTS courses (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    catalog_key VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
    semester TINYINT UNSIGNED NOT NULL,
    sort_order SMALLINT UNSIGNED NOT NULL,
    code VARCHAR(24) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    title VARCHAR(160) NOT NULL,
    core_requirement VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NULL,
    credit_hours TINYINT UNSIGNED NULL,
    is_lab TINYINT(1) NOT NULL DEFAULT 0,
    catalog_note VARCHAR(255) NULL,
    UNIQUE KEY uq_courses_sem_order (semester, sort_order),
    CONSTRAINT ck_course_semester CHECK (semester BETWEEN 1 AND 8),
    CONSTRAINT ck_course_credits CHECK (credit_hours IS NULL OR credit_hours BETWEEN 1 AND 6),
    CONSTRAINT ck_course_is_lab CHECK (is_lab IN (0, 1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS student_academic_profiles (
    user_id INT UNSIGNED PRIMARY KEY,
    department_id INT UNSIGNED NOT NULL,
    program_name VARCHAR(120) NOT NULL DEFAULT 'BS Computer Science',
    CONSTRAINT fk_student_acad_user FOREIGN KEY (user_id) REFERENCES user_profiles (id) ON DELETE CASCADE,
    CONSTRAINT fk_student_acad_dept FOREIGN KEY (department_id) REFERENCES departments (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS course_registrations (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    student_user_id INT UNSIGNED NOT NULL,
    department_id INT UNSIGNED NOT NULL,
    semester TINYINT UNSIGNED NOT NULL,
    total_credits TINYINT UNSIGNED NOT NULL,
    status VARCHAR(10) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'pending',
    decision_note VARCHAR(255) NULL,
    submitted_at DATETIME(6) NOT NULL,
    decided_by_user_id INT UNSIGNED NULL,
    decided_at DATETIME(6) NULL,
    KEY ix_reg_student (student_user_id, semester, id),
    KEY ix_reg_department (department_id, status, id),
    UNIQUE KEY uq_reg_id_student (id, student_user_id),
    CONSTRAINT fk_reg_student FOREIGN KEY (student_user_id) REFERENCES user_profiles (id),
    CONSTRAINT fk_reg_department FOREIGN KEY (department_id) REFERENCES departments (id),
    CONSTRAINT fk_reg_decider FOREIGN KEY (decided_by_user_id) REFERENCES user_profiles (id),
    CONSTRAINT ck_reg_semester CHECK (semester BETWEEN 1 AND 8),
    CONSTRAINT ck_reg_total_credits CHECK (total_credits BETWEEN 1 AND 18),
    CONSTRAINT ck_reg_decision CHECK (
        (status = 'pending' AND decided_by_user_id IS NULL AND decided_at IS NULL)
        OR (status IN ('approved', 'rejected') AND decided_by_user_id IS NOT NULL AND decided_at IS NOT NULL)
    )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS course_registration_items (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    registration_id INT UNSIGNED NOT NULL,
    student_user_id INT UNSIGNED NOT NULL,
    course_id INT UNSIGNED NOT NULL,
    credit_hours TINYINT UNSIGNED NOT NULL,
    active_lock TINYINT(1) NULL,
    UNIQUE KEY uq_reg_item_course (registration_id, course_id),
    UNIQUE KEY uq_active_student_course (student_user_id, course_id, active_lock),
    CONSTRAINT fk_item_registration FOREIGN KEY (registration_id, student_user_id)
        REFERENCES course_registrations (id, student_user_id) ON DELETE CASCADE,
    CONSTRAINT fk_item_course FOREIGN KEY (course_id) REFERENCES courses (id),
    CONSTRAINT ck_item_credits CHECK (credit_hours BETWEEN 1 AND 6),
    CONSTRAINT ck_item_active_lock CHECK (active_lock IS NULL OR active_lock = 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
