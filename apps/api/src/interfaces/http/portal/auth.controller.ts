import { Body, Get, HttpCode, Patch, Post, Res, UseGuards } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Response } from 'express';
import { z } from 'zod';
import {
  ChangePasswordUseCase,
  LoginUseCase,
  SetUserAvailabilityUseCase,
  SetUserLocaleUseCase,
} from '../../../application';
import { PORTAL_LOCALES, type User } from '../../../domain';
import { CurrentUser } from './current-user.decorator';
import { parseInput } from './parse-input.util';
import { AllowPendingPasswordChange, PortalAccess, PortalController, PortalPublic } from './portal-access.decorator';
import { clearSessionCookie, issueSessionCookie } from './session-cookie';
import { type SessionView, toSessionView } from './session-view';

const loginSchema = z.object({ email: z.string().min(1).max(254), password: z.string().min(1).max(256) });
const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(256),
  newPassword: z.string().min(1).max(256),
});

const preferencesSchema = z
  .object({ locale: z.enum(PORTAL_LOCALES).nullable().optional(), isAvailable: z.boolean().optional() })
  .strict()
  .refine((body) => body.locale !== undefined || body.isAvailable !== undefined, 'Nothing to change.');

@PortalController('portal/auth')
export class AuthController {
  constructor(
    private readonly loginUseCase: LoginUseCase,
    private readonly changePasswordUseCase: ChangePasswordUseCase,
    private readonly setUserLocale: SetUserLocaleUseCase,
    private readonly setUserAvailability: SetUserAvailabilityUseCase,
    private readonly jwt: JwtService,
  ) {}

  @Post('login')
  @HttpCode(200)
  @PortalPublic()
  @UseGuards(ThrottlerGuard)
  async login(@Body() body: unknown, @Res({ passthrough: true }) res: Response): Promise<{ user: SessionView }> {
    const { email, password } = parseInput(loginSchema, body);
    const user = await this.loginUseCase.execute(email, password);
    await issueSessionCookie(res, this.jwt, user);
    return { user: toSessionView(user) };
  }

  @Post('logout')
  @HttpCode(204)
  @PortalPublic()
  logout(@Res({ passthrough: true }) res: Response): void {
    clearSessionCookie(res);
  }

  @Get('me')
  @PortalAccess('tenant.read')
  @AllowPendingPasswordChange()
  me(@CurrentUser() user: User): { user: SessionView } {
    return { user: toSessionView(user) };
  }

  /** The signed-in user's own preferences: the portal language (null = the browser's) and being on shift. */
  @Patch('me')
  @PortalAccess('tenant.read')
  @AllowPendingPasswordChange()
  async updateMe(@CurrentUser() user: User, @Body() body: unknown): Promise<{ user: SessionView }> {
    const { locale, isAvailable } = parseInput(preferencesSchema, body);
    let updated = user;
    if (isAvailable !== undefined) updated = await this.setUserAvailability.execute(user.id, isAvailable);
    if (locale !== undefined) updated = await this.setUserLocale.execute(user.id, locale);
    return { user: toSessionView(updated) };
  }

  @Post('change-password')
  @HttpCode(200)
  @PortalAccess('tenant.read')
  @AllowPendingPasswordChange()
  async changePassword(
    @CurrentUser() user: User,
    @Body() body: unknown,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ user: SessionView }> {
    const { currentPassword, newPassword } = parseInput(changePasswordSchema, body);
    const updated = await this.changePasswordUseCase.execute(user.id, currentPassword, newPassword);
    await issueSessionCookie(res, this.jwt, updated);
    return { user: toSessionView(updated) };
  }
}
