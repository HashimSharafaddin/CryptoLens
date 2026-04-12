import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Watchlist } from './entities/watchlist.entity';

@Injectable()
export class WatchlistsService {
  constructor(@InjectRepository(Watchlist) private readonly watchlistRepo: Repository<Watchlist>) {

  }

  async create(createDto: Partial<Watchlist>): Promise<Watchlist> {
    const item = this.watchlistRepo.create(createDto);
    return this.watchlistRepo.save(item);
  }

  async findAll(): Promise<Watchlist[]> {
    return this.watchlistRepo.find({ order: { createdAt: 'DESC' } });
  }

  async findOne(id: number): Promise<Watchlist> {
    const item = await this.watchlistRepo.findOne({ where: { id } });
    if (!item) throw new NotFoundException(`Watchlist item #${id} not found`);
    return item;
  }

  async update(id: number, updateDto: Partial<Watchlist>): Promise<Watchlist> {
    const item = await this.findOne(id);
    Object.assign(item, updateDto);
    return this.watchlistRepo.save(item);
  }

  async remove(id: number): Promise<void> {
    const item = await this.findOne(id);
    await this.watchlistRepo.remove(item);
  }
}
