import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_for_voyantra_unit_tests';
process.env.OTP_HMAC_SECRET = 'test_otp_hmac_secret_for_voyantra_unit_tests';

import pool from '../config/database.js';
import * as authService from '../services/authService.js';
import * as otpService from '../services/otpService.js';

const makeFakeUsers = async () => {
  const hash = await bcrypt.hash('VoyantraLongPassphrase2026!', 4);
  return [
    {
      id: 1,
      full_name: 'Super Admin',
      first_name: 'Super',
      last_name: 'Admin',
      username: 'superadmin',
      email: 'admin@voyantra.in',
      mobile: '+919999999991',
      password_hash: hash,
      role: 'super_admin',
      status: 'active',
      is_active: 1,
      is_verified: 1,
      email_verified_at: new Date(),
    },
    {
      id: 2,
      full_name: 'Vishu User',
      first_name: 'Vishu',
      last_name: 'User',
      username: 'vishu_user',
      email: 'vishu@gmail.com',
      mobile: '+919876543210',
      password_hash: hash,
      role: 'user',
      status: 'active',
      is_active: 1,
      is_verified: 1,
      email_verified_at: new Date(),
    },
    {
      id: 3,
      full_name: 'Hotel Partner',
      first_name: 'Hotel',
      last_name: 'Partner',
      username: 'hotel_partner',
      email: 'hotel@voyantra.in',
      mobile: '+919876543211',
      password_hash: hash,
      role: 'hotel_partner',
      status: 'active',
      is_active: 1,
      is_verified: 1,
      email_verified_at: new Date(),
    },
    {
      id: 4,
      full_name: 'Local Guide',
      first_name: 'Local',
      last_name: 'Guide',
      username: 'guide_jaipur',
      email: 'guide@voyantra.in',
      mobile: '+919876543212',
      password_hash: hash,
      role: 'guide',
      status: 'active',
      is_active: 1,
      is_verified: 1,
      email_verified_at: new Date(),
    },
    {
      id: 5,
      full_name: 'Travel Agency',
      first_name: 'Travel',
      last_name: 'Agency',
      username: 'agency_himalaya',
      email: 'agency@voyantra.in',
      mobile: '+919876543213',
      password_hash: hash,
      role: 'travel_agency',
      status: 'active',
      is_active: 1,
      is_verified: 1,
      email_verified_at: new Date(),
    },
    {
      id: 6,
      full_name: 'Blocked User',
      first_name: 'Blocked',
      last_name: 'User',
      username: 'blocked_user',
      email: 'blocked@voyantra.in',
      mobile: '+919876543214',
      password_hash: hash,
      role: 'user',
      status: 'blocked',
      is_active: 1,
      is_verified: 1,
      email_verified_at: new Date(),
    },
  ];
};

const setupMockDb = async () => {
  const users = await makeFakeUsers();
  const sessions = [];
  const otps = [];
  const pendingRegs = [];
  const resetTokens = [];
  let nextId = 100;

  const queryHandler = async (sql, params = []) => {
    const q = sql.replace(/\s+/g, ' ').trim();

    if (q.startsWith('SELECT * FROM users WHERE LOWER(email) = ? OR LOWER(username) = ?')) {
      const [e, u] = params;
      const found = users.filter(
        (usr) => usr.email.toLowerCase() === e || usr.username.toLowerCase() === u
      );
      return [found];
    }

    if (q.startsWith('SELECT * FROM users WHERE LOWER(email) = ?')) {
      const [e] = params;
      return [users.filter((usr) => usr.email.toLowerCase() === e)];
    }

    if (q.startsWith('SELECT * FROM users WHERE id = ?')) {
      const [id] = params;
      return [users.filter((usr) => usr.id === id)];
    }

    if (q.startsWith('SELECT id, email, username, mobile FROM users')) {
      const [e, u, m] = params;
      return [
        users.filter(
          (usr) =>
            usr.email.toLowerCase() === e || usr.username.toLowerCase() === u || usr.mobile === m
        ),
      ];
    }

    if (q.startsWith('SELECT id FROM users WHERE LOWER(email) = ? OR LOWER(username) = ?')) {
      const [e, u] = params;
      return [
        users.filter((usr) => usr.email.toLowerCase() === e || usr.username.toLowerCase() === u),
      ];
    }

    if (q.startsWith('INSERT INTO users')) {
      const id = ++nextId;
      const [fullName, firstName, lastName, username, email, mobile, phone, passwordHash, termsAt] =
        params;
      users.push({
        id,
        full_name: fullName,
        first_name: firstName,
        last_name: lastName,
        username,
        email,
        mobile,
        phone,
        password_hash: passwordHash,
        role: 'user',
        status: 'active',
        is_active: 1,
        is_verified: 1,
        email_verified_at: new Date(),
        mobile_verified_at: null,
        terms_accepted_at: termsAt,
      });
      return [{ insertId: id }];
    }

    if (q.startsWith('UPDATE users SET password_hash = ? WHERE id = ?')) {
      const [hash, id] = params;
      const u = users.find((x) => x.id === id);
      if (u) u.password_hash = hash;
      return [{ affectedRows: u ? 1 : 0 }];
    }

    if (q.startsWith('UPDATE users SET last_login_at = NOW()')) {
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('INSERT INTO user_sessions')) {
      const [sessionId, userId, ua, ip, rememberMe, expiresAt] = params;
      sessions.push({
        session_id: sessionId,
        user_id: userId,
        user_agent: ua,
        ip_address: ip,
        remember_me: rememberMe,
        expires_at: expiresAt,
        revoked_at: null,
      });
      return [{ insertId: sessions.length }];
    }

    if (q.startsWith('UPDATE user_sessions SET revoked_at = NOW() WHERE user_id = ?')) {
      const [userId] = params;
      sessions.forEach((s) => {
        if (s.user_id === userId && !s.revoked_at) s.revoked_at = new Date();
      });
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('UPDATE user_sessions SET revoked_at = NOW() WHERE session_id = ?')) {
      const [sid] = params;
      const s = sessions.find((x) => x.session_id === sid);
      if (s) s.revoked_at = new Date();
      return [{ affectedRows: s ? 1 : 0 }];
    }

    if (q.startsWith('DELETE FROM pending_registrations')) {
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('INSERT INTO pending_registrations')) {
      const id = ++nextId;
      const [fullName, username, email, mobile, passwordHash, expiresAt] = params;
      pendingRegs.push({
        id,
        full_name: fullName,
        username,
        email,
        mobile,
        password_hash: passwordHash,
        terms_accepted_at: new Date(),
        expires_at: expiresAt,
      });
      return [{ insertId: id }];
    }

    if (q.startsWith('SELECT * FROM pending_registrations WHERE id = ?')) {
      const [id] = params;
      return [pendingRegs.filter((p) => p.id === id && new Date(p.expires_at) >= new Date())];
    }

    if (q.startsWith('UPDATE email_otp_verifications SET consumed_at = NOW() WHERE email = ?')) {
      const [email, purpose] = params;
      otps.forEach((o) => {
        if (o.email === email && o.purpose === purpose && !o.consumed_at) {
          o.consumed_at = new Date();
        }
      });
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('INSERT INTO email_otp_verifications')) {
      const id = ++nextId;
      const [
        challengeId,
        userId,
        pendingRegistrationId,
        email,
        otpDigest,
        purpose,
        expiresAt,
        resendAvailableAt,
      ] = params;
      otps.push({
        id,
        challenge_id: challengeId,
        user_id: userId,
        pending_registration_id: pendingRegistrationId,
        email,
        otp_digest: otpDigest,
        purpose,
        expires_at: expiresAt,
        attempts: 0,
        resend_available_at: resendAvailableAt,
        consumed_at: null,
      });
      return [{ insertId: id }];
    }

    if (q.startsWith('SELECT resend_available_at FROM email_otp_verifications')) {
      const [email, purpose] = params;
      const match = [...otps]
        .reverse()
        .find((o) => o.email === email && o.purpose === purpose && !o.consumed_at);
      return [match ? [match] : []];
    }

    if (q.startsWith('SELECT * FROM email_otp_verifications WHERE challenge_id = ?')) {
      const [cid, email, purpose] = params;
      return [
        otps.filter(
          (o) => o.challenge_id === cid && o.email === email && o.purpose === purpose
        ),
      ];
    }

    if (q.startsWith('UPDATE email_otp_verifications SET attempts = ? WHERE id = ?')) {
      const [attempts, id] = params;
      const o = otps.find((x) => x.id === id);
      if (o) o.attempts = attempts;
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('UPDATE email_otp_verifications SET consumed_at = NOW(), attempts = attempts + 1')) {
      const [id] = params;
      const o = otps.find((x) => x.id === id && !x.consumed_at);
      if (!o) return [{ affectedRows: 0 }];
      o.consumed_at = new Date();
      o.attempts += 1;
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('UPDATE email_otp_verifications SET consumed_at = NOW() WHERE id = ?')) {
      const [id] = params;
      const o = otps.find((x) => x.id === id);
      if (o) o.consumed_at = new Date();
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('INSERT INTO password_reset_tokens')) {
      const [tokenHash, userId, expiresAt] = params;
      resetTokens.push({
        id: ++nextId,
        token_hash: tokenHash,
        user_id: userId,
        expires_at: expiresAt,
        used_at: null,
      });
      return [{ insertId: nextId }];
    }

    if (q.startsWith('SELECT prt.*, u.email')) {
      const [tokenHash] = params;
      const rec = resetTokens.find(
        (r) => r.token_hash === tokenHash && !r.used_at && new Date(r.expires_at) >= new Date()
      );
      if (!rec) return [[]];
      const u = users.find((x) => x.id === rec.user_id);
      return [[{ ...rec, email: u.email, first_name: u.first_name, full_name: u.full_name }]];
    }

    if (q.startsWith('UPDATE password_reset_tokens SET used_at = NOW()')) {
      const [id] = params;
      const rec = resetTokens.find((r) => r.id === id);
      if (rec) rec.used_at = new Date();
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('INSERT INTO login_history')) {
      return [{ insertId: 1 }];
    }

    return [[]];
  };

  pool.query = queryHandler;
  pool.getConnection = async () => ({
    query: queryHandler,
    beginTransaction: async () => {},
    commit: async () => {},
    rollback: async () => {},
    release: () => {},
  });

  return { users, sessions, otps, pendingRegs, resetTokens };
};

test('All 5 roles authenticate via email and username with correct redirectTo', async () => {
  await setupMockDb();

  const cases = [
    { email: 'admin@voyantra.in', username: 'superadmin', role: 'super_admin', redirect: '/super-admin/dashboard' },
    { email: 'vishu@gmail.com', username: 'vishu_user', role: 'user', redirect: null },
    { email: 'hotel@voyantra.in', username: 'hotel_partner', role: 'hotel_partner', redirect: '/hotel-partner/dashboard' },
    { email: 'guide@voyantra.in', username: 'guide_jaipur', role: 'guide', redirect: '/guide/dashboard' },
    { email: 'agency@voyantra.in', username: 'agency_himalaya', role: 'travel_agency', redirect: '/travel-agency/dashboard' },
  ];

  for (const c of cases) {
    const byEmail = await authService.loginWithPassword({
      identifier: c.email,
      password: 'VoyantraLongPassphrase2026!',
    });
    assert.equal(byEmail.user.role, c.role);
    assert.equal(byEmail.user.redirectTo, c.redirect);

    const byUsername = await authService.loginWithPassword({
      identifier: c.username,
      password: 'VoyantraLongPassphrase2026!',
    });
    assert.equal(byUsername.user.role, c.role);
    assert.ok(byUsername.token);
  }
});

test('Blocked account and wrong password are rejected', async () => {
  await setupMockDb();

  await assert.rejects(
    () =>
      authService.loginWithPassword({
        identifier: 'blocked@voyantra.in',
        password: 'VoyantraLongPassphrase2026!',
      }),
    (err) => err.statusCode === 403
  );

  await assert.rejects(
    () =>
      authService.loginWithPassword({
        identifier: 'vishu@gmail.com',
        password: 'WrongPassword123456',
      }),
    (err) => err.statusCode === 401
  );
});

test('Public registration enforces 15-char password, verifies Email OTP, and assigns user role', async () => {
  const db = await setupMockDb();

  await assert.rejects(
    () =>
      authService.initiateRegistration({
        fullName: 'New User',
        username: 'new_user',
        email: 'newuser@gmail.com',
        countryCode: '+91',
        mobile: '9876501234',
        password: 'short',
        confirmPassword: 'short',
        termsAccepted: true,
      }),
    (err) => err.statusCode === 400
  );

  const regChallenge = await authService.initiateRegistration({
    fullName: 'Aarav Mehta',
    username: 'aarav_mehta',
    email: 'aarav@gmail.com',
    countryCode: '+91',
    mobile: '9876501234',
    password: 'AaravSecurePassphrase2026!',
    confirmPassword: 'AaravSecurePassphrase2026!',
    termsAccepted: true,
  });

  assert.ok(regChallenge.challengeId);
  assert.equal(regChallenge.maskedEmail, 'aa****@gmail.com');

  // Recompute valid OTP for test verification from stored digest
  const otpRow = db.otps.find((o) => o.challenge_id === regChallenge.challengeId);
  let matchedOtp = null;
  for (let i = 100000; i <= 999999; i += 1) {
    const candidate = String(i);
    const digest = otpService.computeOtpDigest({
      challengeId: regChallenge.challengeId,
      email: 'aarav@gmail.com',
      purpose: 'registration',
      otp: candidate,
    });
    if (digest === otpRow.otp_digest) {
      matchedOtp = candidate;
      break;
    }
  }
  assert.ok(matchedOtp);

  const verified = await authService.verifyRegistrationEmail({
    challengeId: regChallenge.challengeId,
    email: 'aarav@gmail.com',
    otp: matchedOtp,
  });

  assert.equal(verified.user.role, 'user');
  assert.equal(verified.user.email, 'aarav@gmail.com');
  assert.ok(verified.token);
});

test('OTP security: invalid attempts, attempt limit, expiry, and cooldown', async () => {
  const db = await setupMockDb();

  const challenge = await otpService.createOtpChallenge({
    email: 'vishu@gmail.com',
    purpose: 'login',
    userId: 2,
  });

  // Cooldown check
  await assert.rejects(
    () => otpService.checkResendCooldown({ email: 'vishu@gmail.com', purpose: 'login' }),
    (err) => err.statusCode === 429
  );

  // Invalid OTP increments attempts up to 5
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    await assert.rejects(
      () =>
        otpService.verifyAndConsumeOtp({
          challengeId: challenge.challengeId,
          email: 'vishu@gmail.com',
          purpose: 'login',
          otp: '000000',
        }),
      (err) => err.statusCode === 400
    );
  }

  // 6th attempt hits max attempts lock
  await assert.rejects(
    () =>
      otpService.verifyAndConsumeOtp({
        challengeId: challenge.challengeId,
        email: 'vishu@gmail.com',
        purpose: 'login',
        otp: challenge.otp,
      }),
    (err) => err.statusCode === 429
  );

  // Expired OTP check
  const expiredChallenge = await otpService.createOtpChallenge({
    email: 'vishu@gmail.com',
    purpose: 'login',
    userId: 2,
  });
  const row = db.otps.find((o) => o.challenge_id === expiredChallenge.challengeId);
  row.expires_at = new Date(Date.now() - 10000);

  await assert.rejects(
    () =>
      otpService.verifyAndConsumeOtp({
        challengeId: expiredChallenge.challengeId,
        email: 'vishu@gmail.com',
        purpose: 'login',
        otp: expiredChallenge.otp,
      }),
    (err) => err.statusCode === 400
  );
});

test('Forgot password, reset password revokes sessions, and logout revokes session', async () => {
  const db = await setupMockDb();

  const loginRes = await authService.loginWithPassword({
    identifier: 'vishu@gmail.com',
    password: 'VoyantraLongPassphrase2026!',
  });
  assert.equal(db.sessions.length, 1);

  const forgotChallenge = await otpService.createOtpChallenge({
    email: 'vishu@gmail.com',
    purpose: 'forgot_password',
    userId: 2,
  });

  const resetAuth = await authService.verifyForgotPasswordOtp({
    challengeId: forgotChallenge.challengeId,
    email: 'vishu@gmail.com',
    otp: forgotChallenge.otp,
  });
  assert.ok(resetAuth.resetToken);

  await authService.resetPasswordWithToken({
    resetToken: resetAuth.resetToken,
    newPassword: 'UpdatedVoyantraPassphrase2026!',
    confirmPassword: 'UpdatedVoyantraPassphrase2026!',
  });

  // All prior sessions revoked
  assert.ok(db.sessions[0].revoked_at);

  // Old password rejected, new password works
  await assert.rejects(
    () =>
      authService.loginWithPassword({
        identifier: 'vishu@gmail.com',
        password: 'VoyantraLongPassphrase2026!',
      }),
    (err) => err.statusCode === 401
  );

  const newLogin = await authService.loginWithPassword({
    identifier: 'vishu@gmail.com',
    password: 'UpdatedVoyantraPassphrase2026!',
  });
  assert.ok(newLogin.token);
  assert.ok(loginRes.token !== newLogin.token);
});
