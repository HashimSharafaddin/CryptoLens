import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { UsersService } from './users.service';

@Controller('user')
@UseGuards(AuthGuard('jwt'))
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('dashboard/stats')
  async getDashboardStats(@Req() req: any) {
    return this.usersService.getDashboardStats(req.user.id);
  }
}
