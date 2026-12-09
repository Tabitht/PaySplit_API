import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resendVerificationEmailSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from '../../../src/schemas/auth.schema.js';

const validPassword = 'StrongPass123!';
const anotherValidPassword = 'DifferentPass456!';

describe('Authentication schemas', () => {
  describe('registerSchema', () => {
    const validRegistration = {
      firstName: 'Tabitha',
      lastName: 'Imafidon',
      email: 'tabitha@example.com',
      password: validPassword,
    };

    it('should accept valid registration data', () => {
      expect(registerSchema.safeParse(validRegistration).success).toBe(true);
    });

    it('should normalize the email to lowercase', () => {
      const result = registerSchema.safeParse({
        ...validRegistration,
        email: 'TABITHA@EXAMPLE.COM',
      });

      expect(result.success).toBe(true);

      if (result.success) {
        expect(result.data.email).toBe('tabitha@example.com');
      }
    });

    it('should trim first and last names', () => {
      const result = registerSchema.safeParse({
        ...validRegistration,
        firstName: '  Tabitha  ',
        lastName: '  Imafidon  ',
      });

      expect(result.success).toBe(true);

      if (result.success) {
        expect(result.data.firstName).toBe('Tabitha');
        expect(result.data.lastName).toBe('Imafidon');
      }
    });

    it('should trim whitespace around email addresses', () => {
      const result = registerSchema.safeParse({
        ...validRegistration,
        email: '  TABITHA@EXAMPLE.COM  ',
      });

      expect(result.success).toBe(true);

      if (result.success) {
        expect(result.data.email).toBe('tabitha@example.com');
      }
    });

    it('should reject a missing first name', () => {
      const { firstName: _firstName, ...data } = validRegistration;

      expect(registerSchema.safeParse(data).success).toBe(false);
    });

    it('should reject a missing last name', () => {
      const { lastName: _lastName, ...data } = validRegistration;

      expect(registerSchema.safeParse(data).success).toBe(false);
    });

    it('should reject a missing email', () => {
      const { email: _email, ...data } = validRegistration;

      expect(registerSchema.safeParse(data).success).toBe(false);
    });

    it('should reject a missing password', () => {
      const { password: _password, ...data } = validRegistration;

      expect(registerSchema.safeParse(data).success).toBe(false);
    });

    it('should reject a first name shorter than two characters', () => {
      expect(
        registerSchema.safeParse({
          ...validRegistration,
          firstName: 'T',
        }).success,
      ).toBe(false);
    });

    it('should accept a first name containing exactly two characters', () => {
      expect(
        registerSchema.safeParse({
          ...validRegistration,
          firstName: 'Ta',
        }).success,
      ).toBe(true);
    });

    it('should reject a first name longer than 50 characters', () => {
      expect(
        registerSchema.safeParse({
          ...validRegistration,
          firstName: 'A'.repeat(51),
        }).success,
      ).toBe(false);
    });

    it('should accept a first name containing exactly 50 characters', () => {
      expect(
        registerSchema.safeParse({
          ...validRegistration,
          firstName: 'A'.repeat(50),
        }).success,
      ).toBe(true);
    });

    it('should reject a last name shorter than two characters', () => {
      expect(
        registerSchema.safeParse({
          ...validRegistration,
          lastName: 'I',
        }).success,
      ).toBe(false);
    });

    it('should reject a last name longer than 50 characters', () => {
      expect(
        registerSchema.safeParse({
          ...validRegistration,
          lastName: 'A'.repeat(51),
        }).success,
      ).toBe(false);
    });

    it('should reject an invalid email address', () => {
      expect(
        registerSchema.safeParse({
          ...validRegistration,
          email: 'not-an-email',
        }).success,
      ).toBe(false);
    });

    it('should reject an email address longer than 254 characters', () => {
      const longEmail = `${'a'.repeat(243)}@example.com`;

      expect(longEmail.length).toBeGreaterThan(254);

      expect(
        registerSchema.safeParse({
          ...validRegistration,
          email: longEmail,
        }).success,
      ).toBe(false);
    });

    it('should accept an email address containing 254 characters when valid', () => {
      const localPart = 'a'.repeat(242);
      const email = `${localPart}@example.com`;

      expect(email.length).toBe(254);

      expect(
        registerSchema.safeParse({
          ...validRegistration,
          email,
        }).success,
      ).toBe(true);
    });

    it('should reject a password shorter than eight characters', () => {
      expect(
        registerSchema.safeParse({
          ...validRegistration,
          password: 'Ab1!',
        }).success,
      ).toBe(false);
    });

    it('should accept a password containing exactly eight characters when all requirements are met', () => {
      expect(
        registerSchema.safeParse({
          ...validRegistration,
          password: 'Abc123!@',
        }).success,
      ).toBe(true);
    });

    it('should reject a password longer than 128 characters', () => {
      expect(
        registerSchema.safeParse({
          ...validRegistration,
          password: `A${'a'.repeat(124)}1!ab`,
        }).success,
      ).toBe(false);
    });
    it('should accept a password containing exactly 128 characters when all requirements are met', () => {
      const password = `A${'a'.repeat(123)}1!ab`;

      expect(password).toHaveLength(128);

      expect(
        registerSchema.safeParse({
          ...validRegistration,
          password,
        }).success,
      ).toBe(true);
    });
    it('should accept a password containing exactly 128 characters when all requirements are met', () => {
      const password = `A${'a'.repeat(123)}1!ab`;
      expect(password).toHaveLength(128);

      expect(
        registerSchema.safeParse({
          ...validRegistration,
          password,
        }).success,
      ).toBe(true);
    });

    it('should reject a password without an uppercase letter', () => {
      expect(
        registerSchema.safeParse({
          ...validRegistration,
          password: 'strongpass123!',
        }).success,
      ).toBe(false);
    });

    it('should reject a password without a lowercase letter', () => {
      expect(
        registerSchema.safeParse({
          ...validRegistration,
          password: 'STRONGPASS123!',
        }).success,
      ).toBe(false);
    });

    it('should reject a password without a number', () => {
      expect(
        registerSchema.safeParse({
          ...validRegistration,
          password: 'StrongPassword!',
        }).success,
      ).toBe(false);
    });

    it('should reject a password without a special character', () => {
      expect(
        registerSchema.safeParse({
          ...validRegistration,
          password: 'StrongPassword123',
        }).success,
      ).toBe(false);
    });

    it('should not trim or normalize passwords', () => {
      const password = ' StrongPass123! ';

      const result = registerSchema.safeParse({
        ...validRegistration,
        password,
      });

      expect(result.success).toBe(true);

      if (result.success) {
        expect(result.data.password).toBe(password);
      }
    });

    it('should allow countryCode and phoneNumber to be omitted', () => {
      expect(registerSchema.safeParse(validRegistration).success).toBe(true);
    });

    it('should normalize countryCode to uppercase', () => {
      const result = registerSchema.safeParse({
        ...validRegistration,
        countryCode: 'ng',
      });

      expect(result.success).toBe(true);

      if (result.success) {
        expect(result.data.countryCode).toBe('NG');
      }
    });

    it('should trim countryCode', () => {
      const result = registerSchema.safeParse({
        ...validRegistration,
        countryCode: ' ng ',
      });

      expect(result.success).toBe(true);

      if (result.success) {
        expect(result.data.countryCode).toBe('NG');
      }
    });

    it('should reject a country code that is not two characters', () => {
      expect(
        registerSchema.safeParse({
          ...validRegistration,
          countryCode: 'NGA',
        }).success,
      ).toBe(false);
    });

    it('should reject a country code containing numbers', () => {
      expect(
        registerSchema.safeParse({
          ...validRegistration,
          countryCode: 'N1',
        }).success,
      ).toBe(false);
    });

    it('should accept a valid international phone number', () => {
      expect(
        registerSchema.safeParse({
          ...validRegistration,
          phoneNumber: '+2348012345678',
        }).success,
      ).toBe(true);
    });

    it('should trim whitespace around a phone number', () => {
      const result = registerSchema.safeParse({
        ...validRegistration,
        phoneNumber: '  +2348012345678  ',
      });

      expect(result.success).toBe(true);

      if (result.success) {
        expect(result.data.phoneNumber).toBe('+2348012345678');
      }
    });

    it('should reject a phone number without the international prefix', () => {
      expect(
        registerSchema.safeParse({
          ...validRegistration,
          phoneNumber: '08012345678',
        }).success,
      ).toBe(false);
    });

    it('should reject a phone number beginning with +0', () => {
      expect(
        registerSchema.safeParse({
          ...validRegistration,
          phoneNumber: '+0123456789',
        }).success,
      ).toBe(false);
    });

    it('should reject a phone number shorter than the E.164 minimum', () => {
      expect(
        registerSchema.safeParse({
          ...validRegistration,
          phoneNumber: '+1234567',
        }).success,
      ).toBe(false);
    });

    it('should reject a phone number longer than the E.164 maximum', () => {
      expect(
        registerSchema.safeParse({
          ...validRegistration,
          phoneNumber: `+1${'2'.repeat(15)}`,
        }).success,
      ).toBe(false);
    });

    it('should reject a phone number containing letters', () => {
      expect(
        registerSchema.safeParse({
          ...validRegistration,
          phoneNumber: '+23480ABC5678',
        }).success,
      ).toBe(false);
    });

    it('should reject an explicitly empty optional country code', () => {
      expect(
        registerSchema.safeParse({
          ...validRegistration,
          countryCode: '',
        }).success,
      ).toBe(false);
    });

    it('should reject an explicitly empty optional phone number', () => {
      expect(
        registerSchema.safeParse({
          ...validRegistration,
          phoneNumber: '',
        }).success,
      ).toBe(false);
    });
  });

  describe('loginSchema', () => {
    const validLogin = {
      email: 'tabitha@example.com',
      password: validPassword,
    };

    it('should accept valid login data', () => {
      expect(loginSchema.safeParse(validLogin).success).toBe(true);
    });

    it('should normalize the email address', () => {
      const result = loginSchema.safeParse({
        ...validLogin,
        email: '  TABITHA@EXAMPLE.COM ',
      });

      expect(result.success).toBe(true);

      if (result.success) {
        expect(result.data.email).toBe('tabitha@example.com');
      }
    });

    it('should reject an invalid email address', () => {
      expect(
        loginSchema.safeParse({
          ...validLogin,
          email: 'invalid-email',
        }).success,
      ).toBe(false);
    });

    it('should reject a missing email', () => {
      expect(loginSchema.safeParse({ password: validPassword }).success).toBe(
        false,
      );
    });

    it('should reject a missing password', () => {
      expect(
        loginSchema.safeParse({ email: 'tabitha@example.com' }).success,
      ).toBe(false);
    });

    it('should reject an empty password', () => {
      expect(
        loginSchema.safeParse({
          ...validLogin,
          password: '',
        }).success,
      ).toBe(false);
    });

    it('should not apply registration password complexity rules during login', () => {
      expect(
        loginSchema.safeParse({
          email: 'tabitha@example.com',
          password: 'legacy-password',
        }).success,
      ).toBe(true);
    });

    it('should not trim the login password', () => {
      const password = ' password with spaces ';

      const result = loginSchema.safeParse({
        email: 'tabitha@example.com',
        password,
      });

      expect(result.success).toBe(true);

      if (result.success) {
        expect(result.data.password).toBe(password);
      }
    });
  });

  describe('verifyEmailSchema', () => {
    it('should accept a valid verification token', () => {
      expect(
        verifyEmailSchema.safeParse({
          token: 'valid-verification-token',
        }).success,
      ).toBe(true);
    });

    it('should trim whitespace around the token', () => {
      const result = verifyEmailSchema.safeParse({
        token: '  verification-token  ',
      });

      expect(result.success).toBe(true);

      if (result.success) {
        expect(result.data.token).toBe('verification-token');
      }
    });

    it('should reject a missing token', () => {
      expect(verifyEmailSchema.safeParse({}).success).toBe(false);
    });

    it('should reject an empty token', () => {
      expect(
        verifyEmailSchema.safeParse({
          token: '',
        }).success,
      ).toBe(false);
    });

    it('should reject a whitespace-only token', () => {
      expect(
        verifyEmailSchema.safeParse({
          token: '   ',
        }).success,
      ).toBe(false);
    });
  });

  describe('resendVerificationEmailSchema', () => {
    it('should accept a valid email address', () => {
      expect(
        resendVerificationEmailSchema.safeParse({
          email: 'tabitha@example.com',
        }).success,
      ).toBe(true);
    });

    it('should normalize the email address', () => {
      const result = resendVerificationEmailSchema.safeParse({
        email: '  TABITHA@EXAMPLE.COM ',
      });

      expect(result.success).toBe(true);

      if (result.success) {
        expect(result.data.email).toBe('tabitha@example.com');
      }
    });

    it('should reject an invalid email address', () => {
      expect(
        resendVerificationEmailSchema.safeParse({
          email: 'invalid',
        }).success,
      ).toBe(false);
    });

    it('should reject a missing email', () => {
      expect(resendVerificationEmailSchema.safeParse({}).success).toBe(false);
    });
  });

  describe('forgotPasswordSchema', () => {
    it('should accept a valid email address', () => {
      expect(
        forgotPasswordSchema.safeParse({
          email: 'tabitha@example.com',
        }).success,
      ).toBe(true);
    });

    it('should normalize the email address', () => {
      const result = forgotPasswordSchema.safeParse({
        email: 'TABITHA@EXAMPLE.COM',
      });

      expect(result.success).toBe(true);

      if (result.success) {
        expect(result.data.email).toBe('tabitha@example.com');
      }
    });

    it('should reject an invalid email address', () => {
      expect(
        forgotPasswordSchema.safeParse({
          email: 'not-an-email',
        }).success,
      ).toBe(false);
    });

    it('should reject a missing email', () => {
      expect(forgotPasswordSchema.safeParse({}).success).toBe(false);
    });
  });

  describe('resetPasswordSchema', () => {
    const validReset = {
      token: 'valid-reset-token',
      newPassword: validPassword,
      confirmPassword: validPassword,
    };

    it('should accept valid password reset data', () => {
      expect(resetPasswordSchema.safeParse(validReset).success).toBe(true);
    });

    it('should trim whitespace around the reset token', () => {
      const result = resetPasswordSchema.safeParse({
        ...validReset,
        token: '  reset-token  ',
      });

      expect(result.success).toBe(true);

      if (result.success) {
        expect(result.data.token).toBe('reset-token');
      }
    });

    it('should reject a missing reset token', () => {
      const { token: _token, ...data } = validReset;

      expect(resetPasswordSchema.safeParse(data).success).toBe(false);
    });

    it('should reject an empty reset token', () => {
      expect(
        resetPasswordSchema.safeParse({
          ...validReset,
          token: '',
        }).success,
      ).toBe(false);
    });

    it('should reject a missing new password', () => {
      const { newPassword: _newPassword, ...data } = validReset;

      expect(resetPasswordSchema.safeParse(data).success).toBe(false);
    });

    it('should reject a missing confirmation password', () => {
      const { confirmPassword: _confirmPassword, ...data } = validReset;

      expect(resetPasswordSchema.safeParse(data).success).toBe(false);
    });

    it('should reject an empty confirmation password', () => {
      expect(
        resetPasswordSchema.safeParse({
          ...validReset,
          confirmPassword: '',
        }).success,
      ).toBe(false);
    });

    it('should reject passwords that do not match', () => {
      const result = resetPasswordSchema.safeParse({
        ...validReset,
        confirmPassword: anotherValidPassword,
      });

      expect(result.success).toBe(false);

      if (!result.success) {
        expect(result.error.issues).toContainEqual(
          expect.objectContaining({
            message: 'Passwords do not match.',
            path: ['confirmPassword'],
          }),
        );
      }
    });

    it('should reject a new password that does not meet complexity requirements', () => {
      expect(
        resetPasswordSchema.safeParse({
          ...validReset,
          newPassword: 'weakpassword',
          confirmPassword: 'weakpassword',
        }).success,
      ).toBe(false);
    });

    it('should not trim the new password', () => {
      const password = ' StrongPass123! ';

      const result = resetPasswordSchema.safeParse({
        ...validReset,
        newPassword: password,
        confirmPassword: password,
      });

      expect(result.success).toBe(true);

      if (result.success) {
        expect(result.data.newPassword).toBe(password);
      }
    });
  });

  describe('changePasswordSchema', () => {
    const validChange = {
      currentPassword: 'CurrentPassword123!',
      newPassword: validPassword,
      confirmNewPassword: validPassword,
    };

    it('should accept valid password change data', () => {
      expect(changePasswordSchema.safeParse(validChange).success).toBe(true);
    });

    it('should reject a missing current password', () => {
      const { currentPassword: _currentPassword, ...data } = validChange;

      expect(changePasswordSchema.safeParse(data).success).toBe(false);
    });

    it('should reject an empty current password', () => {
      expect(
        changePasswordSchema.safeParse({
          ...validChange,
          currentPassword: '',
        }).success,
      ).toBe(false);
    });

    it('should reject a missing new password', () => {
      const { newPassword: _newPassword, ...data } = validChange;

      expect(changePasswordSchema.safeParse(data).success).toBe(false);
    });

    it('should reject a missing new password confirmation', () => {
      const { confirmNewPassword: _confirmNewPassword, ...data } = validChange;

      expect(changePasswordSchema.safeParse(data).success).toBe(false);
    });

    it('should reject an empty new password confirmation', () => {
      expect(
        changePasswordSchema.safeParse({
          ...validChange,
          confirmNewPassword: '',
        }).success,
      ).toBe(false);
    });

    it('should reject a new password that does not match its confirmation', () => {
      const result = changePasswordSchema.safeParse({
        ...validChange,
        confirmNewPassword: anotherValidPassword,
      });

      expect(result.success).toBe(false);

      if (!result.success) {
        expect(result.error.issues).toContainEqual(
          expect.objectContaining({
            message: 'Passwords do not match.',
            path: ['confirmNewPassword'],
          }),
        );
      }
    });

    it('should reject a new password identical to the current password', () => {
      const result = changePasswordSchema.safeParse({
        currentPassword: validPassword,
        newPassword: validPassword,
        confirmNewPassword: validPassword,
      });

      expect(result.success).toBe(false);

      if (!result.success) {
        expect(result.error.issues).toContainEqual(
          expect.objectContaining({
            message:
              'New password must be different from your current password.',
            path: ['newPassword'],
          }),
        );
      }
    });

    it('should allow a new password that differs from the current password', () => {
      expect(
        changePasswordSchema.safeParse({
          currentPassword: 'OldPassword123!',
          newPassword: validPassword,
          confirmNewPassword: validPassword,
        }).success,
      ).toBe(true);
    });

    it('should reject a new password that does not meet complexity requirements', () => {
      expect(
        changePasswordSchema.safeParse({
          ...validChange,
          newPassword: 'weakpassword',
          confirmNewPassword: 'weakpassword',
        }).success,
      ).toBe(false);
    });

    it('should not trim password values', () => {
      const password = ' NewStrongPass123! ';

      const result = changePasswordSchema.safeParse({
        currentPassword: 'CurrentPassword123!',
        newPassword: password,
        confirmNewPassword: password,
      });

      expect(result.success).toBe(true);

      if (result.success) {
        expect(result.data.newPassword).toBe(password);
        expect(result.data.confirmNewPassword).toBe(password);
      }
    });

    it('should report both mismatch and unchanged-password issues when both rules fail', () => {
      const result = changePasswordSchema.safeParse({
        currentPassword: validPassword,
        newPassword: validPassword,
        confirmNewPassword: anotherValidPassword,
      });

      expect(result.success).toBe(false);

      if (!result.success) {
        expect(result.error.issues).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              message: 'Passwords do not match.',
              path: ['confirmNewPassword'],
            }),
            expect.objectContaining({
              message:
                'New password must be different from your current password.',
              path: ['newPassword'],
            }),
          ]),
        );
      }
    });
  });
});
