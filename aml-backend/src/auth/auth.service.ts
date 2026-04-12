import { Injectable } from '@nestjs/common';
import { UnauthorizedJsonException } from '../common/exceptions/unauthorized.exception';
import { JwtService } from '@nestjs/jwt';
import { UsersService } from '../users/users.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

export interface JwtPayload {
  sub: number;
  email: string;
}

export interface AuthResponse {
  access_token: string;
  user: { id: number; name: string; email: string; createdAt: Date };
}

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async register(dto: RegisterDto): Promise<AuthResponse> {
    const user = await this.usersService.create(dto.name, dto.email, dto.password);
    const token = this.jwtService.sign({
      sub: user.id,
      email: user.email,
    } as JwtPayload);

    // Audit log
    await this.auditLogs.create('REGISTER', `New user registered: ${user.email}`, user.id);

    return {
      access_token: token,
      user: { id: user.id, name: user.name, email: user.email, createdAt: user.createdAt },
    };
  }

  async login(dto: LoginDto): Promise<AuthResponse> {
    const user = await this.usersService.findByEmail(dto.email);
    if (!user) {
      throw new UnauthorizedJsonException('Invalid email or password');
    }
    const valid = await this.usersService.validatePassword(user, dto.password);
    if (!valid) {
      throw new UnauthorizedJsonException('Invalid email or password');
    }
    const token = this.jwtService.sign({
      sub: user.id,
      email: user.email,
    } as JwtPayload);

    // Audit log
    await this.auditLogs.create('LOGIN', `User ${user.email} logged in`, user.id);

    return {
      access_token: token,
      user: { id: user.id, name: user.name, email: user.email, createdAt: user.createdAt },
    };
  }

  async validateUserById(userId: number) {
    return this.usersService.findById(userId);
  }

  async changePassword(userId: number, dto: import('./dto/change-password.dto').ChangePasswordDto): Promise<void> {
    const user = await this.usersService.findById(userId);
    if (!user) {
      throw new UnauthorizedJsonException('User not found');
    }
    const valid = await this.usersService.validatePassword(user, dto.currentPassword);
    if (!valid) {
      throw new UnauthorizedJsonException('Current password is incorrect');
    }
    await this.usersService.updatePassword(userId, dto.newPassword);

    // Audit log
    await this.auditLogs.create('CHANGE_PASSWORD', `User changed their password`, userId);
  }
}
