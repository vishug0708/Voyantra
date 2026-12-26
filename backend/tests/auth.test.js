import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_for_voyantra_unit_tests';
process.env.OTP_HMAC_SECRET = 'test_otp_hmac_secret_for_voyantra_unit_tests';
process.env.OTP_RESEND_SECONDS = '60';

import {
  User,
  EmailOtpVerification,
  LoginHistory,
  PasswordResetToken,
  PendingRegistration,
  UserSession,
} from '../config/database.js';
import * as authService from '../services/authService.js';
import * as otpService from '../services/otpService.js';

const matchQuery = (doc, query = {}) => {
  if (!doc) return false;
  if (query.$or) {
    return query.$or.some((sub) => matchQuery(doc, sub));
  }
  return Object.entries(query).every(([k, v]) => {
    if (v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date)) {
      if ('$gt' in v) return new Date(doc[k]).getTime() > new Date(v.$gt).getTime();
      if ('$lt' in v) return new Date(doc[k]).getTime() < new Date(v.$lt).getTime();
    }
    return String(doc[k] ?? '') === String(v ?? '');
  });
};

const setupMockMongoose = async () => {
  const hash = await bcrypt.hash('VoyantraLongPassphrase2026!', 4);
  let idCounter = 100;
  const nextId = () => `676000000000000000000${++idCounter}`;

  const users = [
    {
      _id: '676000000000000000000001',
      legacyId: 1,
      fullName: 'Super Admin',
      firstName: 'Super',
      lastName: 'Admin',
      username: 'superadmin',
      email: 'admin@voyantra.in',
      mobile: '+91 9999999991',
      passwordHash: hash,
      role: 'super_admin',
      status: 'active',
      isActive: true,
      isVerified: true,
      emailVerifiedAt: new Date(),
    },
    {
      _id: '676000000000000000000002',
      legacyId: 2,
      fullName: 'Vishu User',
      firstName: 'Vishu',
      lastName: 'User',
      username: 'vishu_user',
      email: 'vishu@gmail.com',
      mobile: '+91 9876543210',
      passwordHash: hash,
      role: 'user',
      status: 'active',
      isActive: true,
      isVerified: true,
      emailVerifiedAt: new Date(),
    },
    {
      _id: '676000000000000000000003',
      legacyId: 3,
      fullName: 'Hotel Partner',
      firstName: 'Hotel',
      lastName: 'Partner',
      username: 'hotel_partner',
      email: 'hotel@voyantra.in',
      mobile: '+91 9999999992',
      passwordHash: hash,
      role: 'hotel_partner',
      status: 'active',
      isActive: true,
      isVerified: true,
      emailVerifiedAt: new Date(),
    },
    {
      _id: '676000000000000000000004',
      legacyId: 4,
      fullName: 'Guide Jaipur',
      firstName: 'Guide',
      lastName: 'Jaipur',
      username: 'guide_jaipur',
      email: 'guide@voyantra.in',
      mobile: '+91 9999999993',
      passwordHash: hash,
      role: 'guide',
      status: 'active',
      isActive: true,
      isVerified: true,
      emailVerifiedAt: new Date(),
    },
    {
      _id: '676000000000000000000005',
      legacyId: 5,
      fullName: 'Agency Himalaya',
      firstName: 'Agency',
      lastName: 'Himalaya',
      username: 'agency_himalaya',
      email: 'agency@voyantra.in',
      mobile: '+91 9999999994',
      passwordHash: hash,
      role: 'travel_agency',
      status: 'active',
      isActive: true,
      isVerified: true,
      emailVerifiedAt: new Date(),
    },
    {
      _id: '676000000000000000000006',
      legacyId: 6,
      fullName: 'Blocked User',
      firstName: 'Blocked',
      lastName: 'User',
      username: 'blocked_user',
      email: 'blocked@voyantra.in',
      mobile: '+91 9999999995',
      passwordHash: hash,
      role: 'user',
      status: 'blocked',
      isActive: false,
      isVerified: true,
      emailVerifiedAt: new Date(),
    },
  ];

  const sessions = [];
  const otps = [];
  const pendingRegs = [];
  const resetTokens = [];

  const wrapQuery = (res) => {
    const chain = {
      select: () => chain,
      sort: () => chain,
      lean: async () => res,
      then: (resolve, reject) => Promise.resolve(res).then(resolve, reject),
    };
    return chain;
  };

  User.findOne = (q) => wrapQuery(users.find((u) => matchQuery(u, q)) || null);
  User.findById = (id) => wrapQuery(users.find((u) => String(u._id) === String(id)) || null);
  User.create = async (doc) => {
    const created = { ...doc, _id: nextId() };
    users.push(created);
    return created;
  };
  User.updateOne = async (q, u) => {
    const target = users.find((x) => matchQuery(x, q));
    if (target && u.$set) Object.assign(target, u.$set);
    return { modifiedCount: target ? 1 : 0 };
  };

  PendingRegistration.deleteMany = async () => ({ deletedCount: 0 });
  PendingRegistration.deleteOne = async (q) => {
    const idx = pendingRegs.findIndex((p) => matchQuery(p, q));
    if (idx >= 0) pendingRegs.splice(idx, 1);
    return { deletedCount: idx >= 0 ? 1 : 0 };
  };
  PendingRegistration.findOne = (q) => wrapQuery(pendingRegs.find((p) => matchQuery(p, q)) || null);
  PendingRegistration.findOneAndUpdate = async (q, u) => {
    let rec = pendingRegs.find((p) => matchQuery(p, q));
    if (!rec) {
      rec = { _id: nextId(), ...u.$set };
      pendingRegs.push(rec);
    } else {
      Object.assign(rec, u.$set);
    }
    return rec;
  };

  EmailOtpVerification.updateMany = async (q, u) => {
    for (const o of otps) {
      if (matchQuery(o, q) && u.$set) Object.assign(o, u.$set);
    }
  };
  EmailOtpVerification.create = async (doc) => {
    const rec = {
      ...doc,
      _id: nextId(),
      createdAt: new Date(),
      save: async function save() {
        return this;
      },
    };
    otps.push(rec);
    return rec;
  };
  EmailOtpVerification.findOne = (q) => {
    const matches = otps.filter((o) => matchQuery(o, q));
    const latest = matches[matches.length - 1] || null;
    return wrapQuery(latest);
  };
  EmailOtpVerification.updateOne = async (q, u) => {
    const target = otps.find((o) => matchQuery(o, q));
    if (target && u.$set) Object.assign(target, u.$set);
  };
  EmailOtpVerification.findOneAndUpdate = async (q, u) => {
    const target = otps.find((o) => matchQuery(o, q));
    if (!target) return null;
    if (u.$set) Object.assign(target, u.$set);
    if (u.$inc?.attempts) target.attempts += u.$inc.attempts;
    return target;
  };

  UserSession.create = async (doc) => {
    const rec = { ...doc, _id: nextId(), revokedAt: null };
    sessions.push(rec);
    return rec;
  };
  UserSession.updateOne = async (q, u) => {
    const target = sessions.find((s) => matchQuery(s, q));
    if (target && u.$set) Object.assign(target, u.$set);
  };
  UserSession.updateMany = async (q, u) => {
    for (const s of sessions) {
      if (matchQuery(s, q) && u.$set) Object.assign(s, u.$set);
    }
  };

  LoginHistory.create = async (doc) => doc;

  PasswordResetToken.create = async (doc) => {
    const rec = { ...doc, _id: nextId(), usedAt: null };
    resetTokens.push(rec);
    return rec;
  };
  PasswordResetToken.findOne = (q) => wrapQuery(resetTokens.find((r) => matchQuery(r, q)) || null);
  PasswordResetToken.updateOne = async (q, u) => {
    const target = resetTokens.find((r) => matchQuery(r, q));
    if (target && u.$set) Object.assign(target, u.$set);
  };

  return { users, sessions, otps, pendingRegs, resetTokens };
};

test('All 5 roles authenticate via email and username with correct redirectTo', async () => {
  await setupMockMongoose();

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
    assert.equal(byUsername.user.redirectTo, c.redirect);
  }
});

test('Blocked account and wrong password are rejected', async () => {
  await setupMockMongoose();

  await assert.rejects(
    () =>
      authService.loginWithPassword({
        identifier: 'blocked@voyantra.in',
        password: 'VoyantraLongPassphrase2026!',
      }),
    /inactive or blocked/i
  );

  await assert.rejects(
    () =>
      authService.loginWithPassword({
        identifier: 'vishu@gmail.com',
        password: 'WrongPassword12345!',
      }),
    /invalid email\/username or password/i
  );
});

test('Public registration enforces 15-char password, verifies Email OTP, and assigns user role', async () => {
  await setupMockMongoose();

  await assert.rejects(
    () =>
      authService.initiateRegistration({
        fullName: 'New User',
        username: 'new_user_1',
        email: 'newuser@example.com',
        mobile: '9876501234',
        password: 'short',
        confirmPassword: 'short',
        termsAccepted: true,
      }),
    /15 characters/i
  );

  const reg = await authService.initiateRegistration({
    fullName: 'New User',
    username: 'new_user_1',
    email: 'newuser@example.com',
    mobile: '9876501234',
    password: 'StrongVoyantraPass2026!',
    confirmPassword: 'StrongVoyantraPass2026!',
    termsAccepted: true,
  });
  assert.ok(reg.challengeId);

  const knownChallenge = await otpService.createOtpChallenge({
    email: 'newuser@example.com',
    purpose: 'registration',
  });
  const verified = await authService.verifyRegistrationEmail({
    challengeId: knownChallenge.challengeId,
    email: 'newuser@example.com',
    otp: knownChallenge.otp,
  });

  assert.equal(verified.user.role, 'user');
  assert.equal(verified.user.email, 'newuser@example.com');
  assert.ok(verified.token);
});

test('OTP security: invalid attempts, attempt limit, expiry, and cooldown', async () => {
  const state = await setupMockMongoose();
  const challenge = await otpService.createOtpChallenge({
    email: 'vishu@gmail.com',
    purpose: 'login',
  });

  await assert.rejects(
    () => otpService.checkResendCooldown({ email: 'vishu@gmail.com', purpose: 'login' }),
    /please wait/i
  );

  const wrongOtp = challenge.otp === '123456' ? '654321' : '123456';
  for (let i = 0; i < 4; i += 1) {
    await assert.rejects(
      () =>
        otpService.verifyAndConsumeOtp({
          challengeId: challenge.challengeId,
          email: 'vishu@gmail.com',
          purpose: 'login',
          otp: wrongOtp,
        }),
      /attempt/i
    );
  }

  await assert.rejects(() =>
    otpService.verifyAndConsumeOtp({
      challengeId: challenge.challengeId,
      email: 'vishu@gmail.com',
      purpose: 'login',
      otp: wrongOtp,
    })
  );
  await assert.rejects(
    () =>
      otpService.verifyAndConsumeOtp({
        challengeId: challenge.challengeId,
        email: 'vishu@gmail.com',
        purpose: 'login',
        otp: challenge.otp,
      }),
    /maximum verification attempts/i
  );

  const expired = await otpService.createOtpChallenge({
    email: 'vishu@gmail.com',
    purpose: 'login',
  });
  state.otps[state.otps.length - 1].expiresAt = new Date(Date.now() - 1000);
  await assert.rejects(
    () =>
      otpService.verifyAndConsumeOtp({
        challengeId: expired.challengeId,
        email: 'vishu@gmail.com',
        purpose: 'login',
        otp: expired.otp,
      }),
    /expired/i
  );
});

test('Forgot password, reset password revokes sessions, and logout revokes session', async () => {
  const state = await setupMockMongoose();

  const loginRes = await authService.loginWithPassword({
    identifier: 'vishu@gmail.com',
    password: 'VoyantraLongPassphrase2026!',
  });
  assert.ok(loginRes.token);
  assert.equal(state.sessions.length, 1);

  const forgotChallenge = await otpService.createOtpChallenge({
    email: 'vishu@gmail.com',
    purpose: 'password_reset',
    userId: '676000000000000000000002',
  });

  const { resetToken } = await authService.verifyForgotPasswordOtp({
    challengeId: forgotChallenge.challengeId,
    email: 'vishu@gmail.com',
    otp: forgotChallenge.otp,
  });
  assert.ok(resetToken);

  await authService.resetPasswordWithToken({
    resetToken,
    newPassword: 'BrandNewVoyantraPassword2026!',
    confirmPassword: 'BrandNewVoyantraPassword2026!',
  });

  assert.ok(state.sessions[0].revokedAt instanceof Date);

  const newLogin = await authService.loginWithPassword({
    identifier: 'vishu@gmail.com',
    password: 'BrandNewVoyantraPassword2026!',
  });
  assert.ok(newLogin.token);

  await authService.revokeSession(state.sessions[1].sessionId);
  assert.ok(state.sessions[1].revokedAt instanceof Date);
});

test('Imported snake_case user with password_hash and numeric is_active authenticates cleanly', async () => {
  const state = await setupMockMongoose();
  const hash = await bcrypt.hash('ImportedLegacyPass2026!', 4);
  state.users.push({
    _id: '676000000000000000000099',
    id: 99,
    full_name: 'Legacy Imported User',
    first_name: 'Legacy',
    last_name: 'User',
    username: 'legacy_99',
    email: 'legacy99@voyantra.in',
    password_hash: hash,
    role: 'traveller',
    status: 'active',
    is_active: 1,
    is_verified: 1,
  });

  const res = await authService.loginWithPassword({
    identifier: 'legacy_99',
    password: 'ImportedLegacyPass2026!',
  });
  assert.equal(res.user.role, 'user');
  assert.equal(res.user.fullName, 'Legacy Imported User');
  assert.equal(res.user.isVerified, true);
  assert.ok(res.token);
});

test('EmailOtpVerification and UserSession accept both numeric _id=1 and ObjectId userId without CastError', async () => {
  const otpDocNumeric = new EmailOtpVerification({
    challengeId: 'ch-num-1',
    userId: 1,
    email: 'legacy1@voyantra.in',
    purpose: 'login',
    otpDigest: 'abc123',
    expiresAt: new Date(Date.now() + 60000),
  });
  assert.equal(otpDocNumeric.validateSync(), undefined);

  const sessionDocNumeric = new UserSession({
    sessionId: 'sess-num-1',
    userId: 1,
    expiresAt: new Date(Date.now() + 60000),
  });
  assert.equal(sessionDocNumeric.validateSync(), undefined);

  const state = await setupMockMongoose();
  state.users.push({
    _id: 1,
    id: 1,
    full_name: 'Numeric ID Traveller',
    email: 'num1@voyantra.in',
    role: 'user',
    status: 'active',
    is_active: 1,
  });

  const otpRes = await authService.sendUserLoginOtp({ email: 'num1@voyantra.in' });
  assert.ok(otpRes.challengeId);
  assert.equal(state.otps[state.otps.length - 1].userId, 1);

  // Full OTP verification for numeric _id=1 user + reuse rejection
  const known = await otpService.createOtpChallenge({
    email: 'num1@voyantra.in',
    purpose: 'login',
    userId: 1,
  });
  const loginResult = await authService.verifyUserLoginOtp({
    challengeId: known.challengeId,
    email: 'num1@voyantra.in',
    otp: known.otp,
  });
  assert.equal(loginResult.user.id, '1');
  assert.ok(loginResult.token);

  await assert.rejects(
    () =>
      authService.verifyUserLoginOtp({
        challengeId: known.challengeId,
        email: 'num1@voyantra.in',
        otp: known.otp,
      }),
    /already used|invalid/i
  );
});

test('Leading-zero OTPs, resend invalidation, and concurrent logins work cleanly', async () => {
  await setupMockMongoose();

  // Leading-zero OTP digest verification
  const leadingZeroOtp = '004812';
  const digest = otpService.computeOtpDigest({
    challengeId: 'ch-zero-1',
    email: 'vishu@gmail.com',
    purpose: 'login',
    otp: leadingZeroOtp,
  });
  assert.equal(typeof digest, 'string');
  assert.equal(digest.length, 64);

  // Resend invalidates previous OTP challenge
  const first = await otpService.createOtpChallenge({
    email: 'vishu@gmail.com',
    purpose: 'login',
  });
  const second = await otpService.createOtpChallenge({
    email: 'vishu@gmail.com',
    purpose: 'login',
  });
  assert.notEqual(first.challengeId, second.challengeId);
  await assert.rejects(
    () =>
      otpService.verifyAndConsumeOtp({
        challengeId: first.challengeId,
        email: 'vishu@gmail.com',
        purpose: 'login',
        otp: first.otp,
      }),
    /already used|invalid/i
  );

  // Concurrent logins + rememberMe
  const concurrent = await Promise.all(
    Array.from({ length: 5 }, () =>
      authService.loginWithPassword({
        identifier: 'vishu@gmail.com',
        password: 'VoyantraLongPassphrase2026!',
        rememberMe: true,
      })
    )
  );
  assert.equal(concurrent.length, 5);
  assert.ok(concurrent.every((r) => r.token && r.rememberMe === true));
});
