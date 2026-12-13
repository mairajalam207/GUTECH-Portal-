-- Run once with a privileged MySQL account (e.g. root) after applying migration 005_course_registration.sql
-- so the least-privilege runtime user (`gu_tech_app`@`127.0.0.1`) can serve Course Registration endpoints.

GRANT SELECT ON `gu_tech_demo`.`departments` TO 'gu_tech_app'@'127.0.0.1';
GRANT SELECT ON `gu_tech_demo`.`courses` TO 'gu_tech_app'@'127.0.0.1';
GRANT SELECT, UPDATE (`program_name`) ON `gu_tech_demo`.`student_academic_profiles` TO 'gu_tech_app'@'127.0.0.1';
GRANT SELECT, INSERT, UPDATE, DELETE ON `gu_tech_demo`.`course_registrations` TO 'gu_tech_app'@'127.0.0.1';
GRANT SELECT, INSERT, UPDATE, DELETE ON `gu_tech_demo`.`course_registration_items` TO 'gu_tech_app'@'127.0.0.1';
FLUSH PRIVILEGES;
