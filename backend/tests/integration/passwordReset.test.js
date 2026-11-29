import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  afterAll,
  vi,
} from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createHash } from 'node:crypto';
import app from '../../src/app.js';
import { prisma } from '../../src/config/db.js';
import { resetDb } from '../helpers/resetDb.js';
import { mailer } from '../../src/modules/notifications/mailer.js';

const OLD_PASSWORD = 'padel1234';
const NEW_PASSWORD = 'newPadel99';
const SAME_ANSWER =
  'If an account exists with this email, a link to reset the password has been sent. It is valid for 1 hour.';

let sendMock;

// The token is only in the email: read it from the link of the last email.
const tokenFromLastEmail = () => {
  const { text } = sendMock.mock.calls.at(-1)[0];
  return text.match(/reset-password\?token=([a-f0-9]+)/)[1];
};

const forgot = (email) =>
  request(app).post('/api/auth/forgot-password').send({ email });

const reset = (token, password = NEW_PASSWORD) =>
  request(app).post('/api/auth/reset-password').send({ token, password });

const login = (password, agent = request(app)) =>
  agent.post('/api/auth/login').send({ email: 'ada@example.com', password });

// FR-04: a forgotten password is reset with a single-use link valid 1 hour.
describe('password reset', () => {
  beforeEach(async () => {
    sendMock = vi.spyOn(mailer, 'send').mockResolvedValue({});
    await resetDb();
    await prisma.user.create({
      data: {
        firstName: 'Ada',
        lastName: 'Lovelace',
        email: 'ada@example.com',
        phone: '0612345678',
        passwordHash: await bcrypt.hash(OLD_PASSWORD, 4),
        isVerified: true,
      },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  it('gives the same answer whether the email exists or not, and emails only a real account', async () => {
    const known = await forgot('ADA@example.com ');
    const unknown = await forgot('nobody@example.com');

    expect(known.status).toBe(202);
    expect(unknown.status).toBe(202);
    expect(known.body).toEqual({ message: SAME_ANSWER });
    expect(unknown.body).toEqual(known.body);

    expect(sendMock).toHaveBeenCalledTimes(1);
    const email = sendMock.mock.calls[0][0];
    expect(email.to).toBe('ada@example.com');
    expect(email.text).toMatch(
      /http:\/\/localhost:5173\/reset-password\?token=[a-f0-9]{64}/,
    );
    // Only the hash of the token is stored, valid 1 hour.
    const [stored] = await prisma.passwordResetToken.findMany();
    const token = tokenFromLastEmail();
    expect(stored.tokenHash).toBe(
      createHash('sha256').update(token).digest('hex'),
    );
    expect(stored.tokenHash).not.toContain(token);
    const minutes = (stored.expiresAt - stored.createdAt) / 60000;
    expect(Math.round(minutes)).toBe(60);
    expect(
      await prisma.notification.count({ where: { type: 'PASSWORD_RESET' } }),
    ).toBe(1);
  });

  it('sets the new password: the new one works, the old one does not', async () => {
    await forgot('ada@example.com');

    const res = await reset(tokenFromLastEmail());

    expect(res.status).toBe(200);
    expect(res.body.message).toBe(
      'Your password has been changed, you can log in',
    );
    expect((await login(NEW_PASSWORD)).status).toBe(200);
    expect((await login(OLD_PASSWORD)).status).toBe(401);
  });

  it('accepts a link only once', async () => {
    await forgot('ada@example.com');
    const token = tokenFromLastEmail();

    expect((await reset(token)).status).toBe(200);
    const again = await reset(token, 'another123');

    expect(again.status).toBe(400);
    expect(again.body.error.code).toBe('INVALID_TOKEN');
    expect((await login(NEW_PASSWORD)).status).toBe(200);
  });

  it('refuses a link older than 1 hour, and an unknown link', async () => {
    await forgot('ada@example.com');
    const token = tokenFromLastEmail();
    await prisma.passwordResetToken.updateMany({
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    const expired = await reset(token);
    expect(expired.status).toBe(400);
    expect(expired.body.error.code).toBe('TOKEN_EXPIRED');

    const unknown = await reset('a'.repeat(64));
    expect(unknown.status).toBe(400);
    expect(unknown.body.error.code).toBe('INVALID_TOKEN');
    expect((await login(OLD_PASSWORD)).status).toBe(200);
  });

  it('applies the password rules of the registration', async () => {
    await forgot('ada@example.com');

    const res = await reset(tokenFromLastEmail(), 'short');

    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject({
      code: 'VALIDATION_ERROR',
      field: 'password',
      message:
        'Password must be at least 8 characters with a letter and a digit',
    });
    // The link was not used: it still works with a valid password.
    expect((await reset(tokenFromLastEmail())).status).toBe(200);
  });

  it('ends the sessions opened before the reset', async () => {
    const oldSession = request.agent(app);
    await login(OLD_PASSWORD, oldSession);
    expect((await oldSession.get('/api/users/me')).status).toBe(200);

    await forgot('ada@example.com');
    await reset(tokenFromLastEmail());

    const res = await oldSession.get('/api/users/me');
    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe(
      'Your session has expired, please log in again',
    );

    const newSession = request.agent(app);
    await login(NEW_PASSWORD, newSession);
    expect((await newSession.get('/api/users/me')).status).toBe(200);
  });

  it('replaces an older link by a new one, and lifts a login lock', async () => {
    await forgot('ada@example.com');
    const first = tokenFromLastEmail();
    await forgot('ada@example.com');
    const second = tokenFromLastEmail();
    await prisma.loginAttempt.create({
      data: {
        email: 'ada@example.com',
        lockedUntil: new Date(Date.now() + 15 * 60000),
      },
    });

    expect((await reset(first)).status).toBe(400);
    expect((await reset(second)).status).toBe(200);
    expect((await login(NEW_PASSWORD)).status).toBe(200);
  });
});
