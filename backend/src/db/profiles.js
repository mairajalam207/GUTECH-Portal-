export async function lockProfileByFirebaseUid(connection, uid) {
  const [[profile]] = await connection.execute(
    'SELECT id, status FROM user_profiles WHERE firebase_uid = ? FOR UPDATE',
    [uid],
  );
  return profile;
}
