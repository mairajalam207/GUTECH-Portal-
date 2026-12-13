export async function listStudentRecords(database, profileId) {
  const [records] = await database.execute(
    `SELECT id, summary, review_status AS reviewStatus FROM student_records
     WHERE owner_user_id = ? ORDER BY id`,
    [profileId],
  );
  return records;
}

export async function findStudentRecord(database, profileId, recordId) {
  const [[record]] = await database.execute(
    `SELECT id, summary, review_status AS reviewStatus FROM student_records
     WHERE owner_user_id = ? AND id = ?`,
    [profileId, recordId],
  );
  return record;
}
