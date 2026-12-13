import { demoAccounts, demoRoles } from './demoFixtures.js';
import { inTransaction } from '../src/db/transaction.js';

// Setup-only helper for exercising demo role changes and application disablement.
export async function transitionDemoAccess(pool, uid, { role, disable } = {}) {
  if (!demoAccounts.some((account) => account.uid === uid && account.role)) {
    throw new Error('Choose a fictional account with a portal profile.');
  }
  if (disable === true ? role !== undefined : !demoRoles.some(({ code }) => code === role)) {
    throw new Error('Choose a demo role change or disable the account.');
  }
  await inTransaction(pool, async (connection) => {
    const [[{ name }]] = await connection.execute('SELECT DATABASE() AS name');
    if (!/^gu_tech_(demo|test)(_[a-z0-9]+)*$/.test(name)) {
      throw new Error('Access transitions require a disposable demo or test database.');
    }
    const [[profile]] = await connection.execute(
      'SELECT id, role_id AS roleId, status FROM user_profiles WHERE firebase_uid = ? FOR UPDATE', [uid],
    );
    if (!profile) throw new Error('The fictional profile has not been seeded.');
    let roleId = profile.roleId;
    if (role !== undefined) {
      const [[nextRole]] = await connection.execute('SELECT id FROM roles WHERE code = ?', [role]);
      if (!nextRole) throw new Error('The requested demo role has not been seeded.');
      roleId = nextRole.id;
      if (roleId === profile.roleId) return;
    }
    await connection.execute(
      'UPDATE auth_sessions SET revoked_at = UTC_TIMESTAMP(6) WHERE user_id = ? AND revoked_at IS NULL',
      [profile.id],
    );
    await connection.execute('DELETE FROM staff_assignments WHERE user_id = ?', [profile.id]);
    await connection.execute(
      'UPDATE user_profiles SET role_id = ?, status = ? WHERE id = ?',
      [roleId, disable === true ? 'disabled' : profile.status, profile.id],
    );
  });
}
