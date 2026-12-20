import {
  Body,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { ApiRequest } from '@server/root/common/decorators/api-request.decorator';
import { V1Controller } from '@server/root/common/decorators/v1-controller.decorator';
import { AuthService } from '@server/root/modules/auth/auth.service';
import { ForgotPasswordDto } from '@server/root/modules/auth/dto/forgot-password.dto';
import { ResetPasswordDto } from '@server/root/modules/auth/dto/reset-password.dto';
import { RefreshSessionDto } from '@server/root/modules/auth/dto/refresh-session.dto';
import { SignInDto } from '@server/root/modules/auth/dto/sign-in.dto';
import { SignUpDto } from '@server/root/modules/auth/dto/sign-up.dto';
import { UpdateProfileDto } from '@server/root/modules/auth/dto/update-profile.dto';
import type { Request } from 'express';
import { OAuthAuthorizationService } from '@server/root/modules/auth/oauth-authorization.service';
import {
  ApiRoles,
  PublicApi,
} from '@server/root/common/decorators/api-access.decorator';

type ProfileImageUpload = {
  buffer: Buffer;
  mimetype: string;
  size: number;
};

@V1Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly oauthAuthorization: OAuthAuthorizationService,
  ) {}

  @Post('register')
  @PublicApi()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  signUp(@ApiRequest() request: Request, @Body() dto: SignUpDto) {
    return this.authService.signUp(dto, request);
  }

  @Post('login')
  @PublicApi()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  signIn(@ApiRequest() request: Request, @Body() dto: SignInDto) {
    return this.authService.signIn(dto, request);
  }

  @Post('studio/login')
  @PublicApi()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  signInStudio(@ApiRequest() request: Request, @Body() dto: SignInDto) {
    return this.authService.signInStudio(dto, request);
  }

  @Post('refresh')
  @PublicApi()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  refresh(@Body() dto: RefreshSessionDto) {
    return this.authService.refreshSession(dto);
  }

  @Post('logout')
  signOut(@ApiRequest() request: Request) {
    return this.authService.signOut(request);
  }

  @Post('forgot-password')
  @PublicApi()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto);
  }

  @Post('reset-password')
  resetPassword(@ApiRequest() request: Request, @Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(request, dto);
  }

  @Get('me')
  me(@ApiRequest() request: Request) {
    return this.authService.requireUser(request);
  }

  @Get('studio/me')
  studioMe(@ApiRequest() request: Request) {
    return this.authService.requireStudioUser(request);
  }

  @Get('oauth/authorizations/:authorizationId')
  @ApiRoles('editor', 'admin')
  oauthAuthorizationDetails(
    @ApiRequest() request: Request,
    @Param('authorizationId') authorizationId: string,
  ) {
    return this.oauthAuthorization.details(request, authorizationId);
  }

  @Post('oauth/authorizations/:authorizationId/approve')
  @ApiRoles('editor', 'admin')
  approveOAuthAuthorization(
    @ApiRequest() request: Request,
    @Param('authorizationId') authorizationId: string,
  ) {
    return this.oauthAuthorization.decide(request, authorizationId, 'approve');
  }

  @Post('oauth/authorizations/:authorizationId/deny')
  @ApiRoles('editor', 'admin')
  denyOAuthAuthorization(
    @ApiRequest() request: Request,
    @Param('authorizationId') authorizationId: string,
  ) {
    return this.oauthAuthorization.decide(request, authorizationId, 'deny');
  }

  @Get('oauth/grants')
  @ApiRoles('editor', 'admin')
  listOAuthGrants(@ApiRequest() request: Request) {
    return this.oauthAuthorization.listGrants(request);
  }

  @Delete('oauth/grants/:clientId')
  @ApiRoles('editor', 'admin')
  revokeOAuthGrant(
    @ApiRequest() request: Request,
    @Param('clientId', ParseUUIDPipe) clientId: string,
  ) {
    return this.oauthAuthorization.revokeGrant(request, clientId);
  }

  @Post('me/author-access-request')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  requestAuthorAccess(@ApiRequest() request: Request) {
    return this.authService.requestAuthorAccess(request);
  }

  @Post('me/avatar')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 2_097_152 } }))
  uploadAvatar(
    @ApiRequest() request: Request,
    @UploadedFile() file: ProfileImageUpload | undefined,
  ) {
    return this.authService.uploadProfileImage(request, file);
  }

  @Get('me/login-history')
  loginHistory(@ApiRequest() request: Request) {
    return this.authService.listLoginHistory(request);
  }

  @Patch('me')
  updateProfile(@ApiRequest() request: Request, @Body() dto: UpdateProfileDto) {
    return this.authService.updateProfile(request, dto);
  }
}
