import { Controller, Get, Post, Body, Patch, Param, Delete, UseGuards } from '@nestjs/common';
import { WatchlistsService } from './watchlists.service';
import { AuthGuard } from '@nestjs/passport';
import { Watchlist } from './entities/watchlist.entity';

@Controller('watchlists')
@UseGuards(AuthGuard('jwt'))
export class WatchlistsController {
  constructor(private readonly watchlistsService: WatchlistsService) {}

  @Post()
  create(@Body() createDto: Partial<Watchlist>) {
    return this.watchlistsService.create(createDto);
  }

  @Get()
  findAll() {
    return this.watchlistsService.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.watchlistsService.findOne(+id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() updateDto: Partial<Watchlist>) {
    return this.watchlistsService.update(+id, updateDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.watchlistsService.remove(+id);
  }
}
