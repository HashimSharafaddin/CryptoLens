import { Controller, Get, Post, Body, Patch, Param, Delete, UseGuards, Request } from '@nestjs/common';
import { WatchlistsService } from './watchlists.service';
import { AuthGuard } from '@nestjs/passport';
import { Watchlist } from './entities/watchlist.entity';

@Controller('watchlists')
@UseGuards(AuthGuard('jwt'))
export class WatchlistsController {
  constructor(private readonly watchlistsService: WatchlistsService) {}

  @Post()
  create(@Request() req: any, @Body() createDto: Partial<Watchlist>) {
    return this.watchlistsService.create(req.user.sub, createDto);
  }

  @Get()
  findAll(@Request() req: any) {
    return this.watchlistsService.findAll(req.user.sub);
  }

  @Get(':id')
  findOne(@Request() req: any, @Param('id') id: string) {
    return this.watchlistsService.findOne(req.user.sub, +id);
  }

  @Patch(':id')
  update(@Request() req: any, @Param('id') id: string, @Body() updateDto: Partial<Watchlist>) {
    return this.watchlistsService.update(req.user.sub, +id, updateDto);
  }

  @Delete(':id')
  remove(@Request() req: any, @Param('id') id: string) {
    return this.watchlistsService.remove(req.user.sub, +id);
  }
}
