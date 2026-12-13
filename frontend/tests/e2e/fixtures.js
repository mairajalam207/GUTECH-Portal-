import { test as base, expect } from '@playwright/test';
import { demoAccounts } from '../../../backend/seeds/demoFixtures.js';

export const test = base.extend({
  demoAccount: async ({}, use) => {
    await use((uid) => {
      const account = demoAccounts.find((entry) => entry.uid === uid);
      const password = process.env.DEMO_ACCOUNT_PASSWORD;
      if (!account) throw new Error(`Unknown fictional account: ${uid}`);
      if (!password) throw new Error('Set DEMO_ACCOUNT_PASSWORD to the local seed password.');
      return { email: account.email, password };
    });
  },
});

export { expect };

export async function signIn(page, account) {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(account.email);
  await page.getByLabel('Password').fill(account.password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}
